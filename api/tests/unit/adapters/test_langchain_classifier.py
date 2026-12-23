import logging

import pytest
from langchain_core.language_models import GenericFakeChatModel
from langchain_core.messages import AIMessage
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
        "reply": "Thank you for your message.",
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
            reply="I am sorry to hear about this experience.",
        )
    )

    result = LangChainTicketClassifier(chain).classify("The lift is broken").classification

    assert result == TicketClassification(
        priority=Priority.HIGH,
        summary="Lift is out of order.",
        responsible=Responsible.CHAIR_PERSON,
        sentiment=Sentiment.LOW,
        card_type=CardType.URGENT,
        reply="I am sorry to hear about this experience.",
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


def test_reply_over_the_limit_becomes_classification_failed():
    chain = chain_returning(llm_output(reply="a" * 501))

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
    assert "500" in joined
    for word in ("chair_person", "treasurer", "secretary", "high", "medium", "low", "normal"):
        assert word in joined
    for word in ("card_type", "urgent", "question", "complaint", "general"):
        assert word in joined


def test_prompt_explains_sentiment_and_asks_for_a_generic_reply():
    llm = FakeChatModel(llm_output())

    build_ticket_chain(llm).invoke({"ticket_text": "Any text"})

    system = str(llm.messages[0].content).lower()
    assert "sentiment" in system
    assert "negative" in system and "positive" in system
    assert "reply" in system
    assert "do not promise" in system


def test_failure_logs_the_original_error_with_traceback(caplog):
    error = RuntimeError("401 invalid x-api-key")
    caplog.set_level(logging.INFO)

    with pytest.raises(ClassificationFailed):
        LangChainTicketClassifier(chain_raising(error)).classify("Secret ticket text")

    failures = [r for r in caplog.records if r.levelno >= logging.ERROR]
    assert len(failures) == 1
    assert failures[0].exc_info[1] is error
    assert "RuntimeError" in failures[0].getMessage()


def test_invalid_model_output_is_logged_as_an_error(caplog):
    caplog.set_level(logging.INFO)
    chain = chain_returning(llm_output(summary="a" * 301))

    with pytest.raises(ClassificationFailed):
        LangChainTicketClassifier(chain).classify("Long ticket")

    assert any(
        r.levelno >= logging.ERROR and "invalid" in r.getMessage().lower()
        for r in caplog.records
    )


def test_success_logs_duration_and_result_but_not_the_ticket_or_the_reply(caplog):
    caplog.set_level(logging.INFO)
    chain = chain_returning(
        llm_output(
            priority=Priority.MEDIUM,
            sentiment=Sentiment.HIGH,
            reply="That is great to hear, thank you!",
        )
    )

    LangChainTicketClassifier(chain).classify("Private resident complaint")

    messages = [r.getMessage() for r in caplog.records]
    assert any(
        "classified" in m and " ms" in m and "medium" in m and "secretary" in m and "high" in m
        for m in messages
    )
    assert not any("Private resident complaint" in m for m in messages)
    assert not any("great to hear" in m for m in messages)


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
