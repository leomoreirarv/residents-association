import logging

import pytest
from langchain_core.language_models import GenericFakeChatModel
from langchain_core.messages import AIMessage
from langchain_core.output_parsers import PydanticOutputParser
from langchain_core.runnables import RunnableLambda

from app.adapters.llm.langchain_classifier import (
    LangChainTicketClassifier,
    LLMTicketOutput,
    build_ticket_chain,
)
from app.domain.errors import ClassificationFailed
from app.domain.ticket import (
    CardType,
    Priority,
    Responsible,
    Sentiment,
    TicketClassification,
)
from app.domain.usage import TokenUsage


def llm_output(**overrides) -> LLMTicketOutput:
    values = {
        "priority": Priority.LOW,
        "summary": "Short summary.",
        "responsible": Responsible.SECRETARY,
        "sentiment": Sentiment.NORMAL,
        "card_type": CardType.GENERAL,
    }
    values.update(overrides)
    return LLMTicketOutput(**values)


def chain_returning(output):
    return RunnableLambda(lambda _inputs: output)


def chain_raising(error):
    def boom(_inputs):
        raise error

    return RunnableLambda(boom)


def test_maps_llm_output_to_domain_classification():
    chain = chain_returning(
        llm_output(
            priority=Priority.HIGH,
            summary="Lift is out of order.",
            responsible=Responsible.CHAIR_PERSON,
            sentiment=Sentiment.LOW,
            card_type=CardType.URGENT,
        )
    )

    answer = LangChainTicketClassifier(chain).classify("The lift is broken")

    assert answer.responsible is Responsible.CHAIR_PERSON
    assert answer.classification == TicketClassification(
        priority=Priority.HIGH,
        summary="Lift is out of order.",
        sentiment=Sentiment.LOW,
        card_type=CardType.URGENT,
    )


def test_passes_ticket_text_to_the_chain():
    received = {}

    def capture(inputs):
        received.update(inputs)
        return llm_output()

    LangChainTicketClassifier(RunnableLambda(capture)).classify("Hello RA")

    assert received == {"ticket_text": "Hello RA"}


def test_chain_errors_become_classification_failed():
    chain = chain_raising(RuntimeError("network down"))

    with pytest.raises(ClassificationFailed):
        LangChainTicketClassifier(chain).classify("The lift is broken")


def test_summary_over_the_limit_becomes_classification_failed():
    chain = chain_returning(llm_output(summary="a" * 301))

    with pytest.raises(ClassificationFailed):
        LangChainTicketClassifier(chain).classify("Long ticket")


class FakeChatModel:
    """Minimal stand in for a chat model: records the schema it was given."""

    def __init__(self, output):
        self.output = output
        self.schema = None
        self.options = None
        self.messages = None

    def with_structured_output(self, schema, **options):
        self.schema = schema
        self.options = options

        def respond(prompt_value):
            self.messages = prompt_value.to_messages()
            return self.output

        return RunnableLambda(respond)


def test_chain_builds_a_prompt_with_the_ticket_and_asks_for_structured_output():
    expected = llm_output(
        priority=Priority.MEDIUM,
        summary="Noise from flat 4.",
        sentiment=Sentiment.LOW,
    )
    llm = FakeChatModel(expected)

    result = build_ticket_chain(llm).invoke({"ticket_text": "Noise from flat 4 at night"})

    assert result == expected
    assert llm.schema is LLMTicketOutput
    assert llm.options == {"method": "json_schema"}
    joined = " ".join(str(m.content) for m in llm.messages)
    assert "Noise from flat 4 at night" in joined
    assert "300" in joined
    for word in ("chair_person", "treasurer", "secretary", "high", "medium", "low", "normal"):
        assert word in joined
    for word in ("card_type", "urgent", "question", "complaint", "general"):
        assert word in joined


def test_prompt_explains_sentiment_and_asks_for_no_reply():
    llm = FakeChatModel(llm_output())

    build_ticket_chain(llm).invoke({"ticket_text": "Any text"})

    system = str(llm.messages[0].content).lower()
    assert "sentiment" in system
    assert "negative" in system and "positive" in system
    assert "reply" not in system
    assert "reply" not in LLMTicketOutput.model_fields


def test_failure_logs_the_type_and_the_status_but_not_the_message(caplog):
    class AuthenticationError(Exception):
        status_code = 401

    caplog.set_level(logging.DEBUG)

    with pytest.raises(ClassificationFailed):
        LangChainTicketClassifier(chain_raising(AuthenticationError("Secret text"))).classify("Hi")

    [failure] = [r for r in caplog.records if r.levelno >= logging.ERROR]
    assert "AuthenticationError (status_code=401)" in failure.getMessage()
    assert failure.exc_info is None
    assert "Secret text" not in caplog.text


@pytest.mark.parametrize(
    "answer",
    [
        '{"priority": "low", "summary": "Mrs Smith in flat 4',
        '{"priority": "Mrs Smith", "summary": "Mrs Smith in flat 4"}',
        "I cannot help with Mrs Smith.",
    ],
    ids=["cut off", "wrong value", "refusal"],
)
def test_an_answer_that_does_not_parse_is_not_in_the_log(caplog, answer):
    caplog.set_level(logging.DEBUG)
    model = GenericFakeChatModel(messages=iter([AIMessage(content=answer)]))
    parser = PydanticOutputParser(pydantic_object=LLMTicketOutput)
    chain = RunnableLambda(lambda _inputs: "prompt") | model | parser

    with pytest.raises(ClassificationFailed):
        LangChainTicketClassifier(chain).classify("Hi")

    assert "OutputParserException" in caplog.text
    assert "Smith" not in caplog.text


def test_invalid_model_output_is_logged_as_an_error(caplog):
    caplog.set_level(logging.INFO)
    chain = chain_returning(llm_output(summary="a" * 301))

    with pytest.raises(ClassificationFailed):
        LangChainTicketClassifier(chain).classify("Long ticket")

    assert any(
        r.levelno >= logging.ERROR and "invalid" in r.getMessage().lower()
        for r in caplog.records
    )


def test_success_logs_duration_and_result_but_not_the_ticket_or_the_summary(caplog):
    caplog.set_level(logging.INFO)
    chain = chain_returning(
        llm_output(
            priority=Priority.MEDIUM,
            sentiment=Sentiment.HIGH,
            summary="Flat 4 is loud.",
        )
    )

    LangChainTicketClassifier(chain).classify("Private resident complaint")

    messages = [r.getMessage() for r in caplog.records]
    assert any(
        "classified" in m and " ms" in m and "medium" in m and "secretary" in m and "high" in m
        for m in messages
    )
    assert not any("Private resident complaint" in m for m in messages)
    assert not any("Flat 4" in m for m in messages)


def chain_with_usage(output):
    """A chain with a real (fake) chat model inside, so LangChain reports its tokens."""
    message = AIMessage(
        content="{}",
        usage_metadata={"input_tokens": 900, "output_tokens": 120, "total_tokens": 1020},
        response_metadata={"model_name": "m-1"},
    )
    model = GenericFakeChatModel(messages=iter([message]))
    return RunnableLambda(lambda _inputs: "prompt") | model | RunnableLambda(lambda _m: output)


def test_returns_the_tokens_the_model_reported():
    answer = LangChainTicketClassifier(chain_with_usage(llm_output())).classify("Hi")

    assert answer.usage == TokenUsage(input_tokens=900, output_tokens=120)


def test_an_invalid_answer_still_reports_its_tokens():
    chain = chain_with_usage(llm_output(summary="a" * 301))

    with pytest.raises(ClassificationFailed) as failure:
        LangChainTicketClassifier(chain).classify("Hi")

    assert failure.value.usage == TokenUsage(input_tokens=900, output_tokens=120)
