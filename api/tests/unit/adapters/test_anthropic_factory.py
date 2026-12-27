from langchain_core.runnables import RunnableLambda

from app.adapters.llm import anthropic_factory
from app.adapters.llm.langchain_classifier import LangChainTicketClassifier


class SpyChatModel:
    """Records the arguments the factory passes to the chat model."""

    last_kwargs: dict = {}

    def __init__(self, **kwargs):
        SpyChatModel.last_kwargs = kwargs

    def with_structured_output(self, schema, **options):
        return RunnableLambda(lambda value: value)


def test_builds_a_classifier_with_the_given_key_and_model(monkeypatch):
    monkeypatch.setattr(anthropic_factory, "ChatAnthropic", SpyChatModel)

    classifier = anthropic_factory.create_anthropic_classifier(api_key="sk-x", model="m-1")

    assert isinstance(classifier, LangChainTicketClassifier)
    assert SpyChatModel.last_kwargs["api_key"] == "sk-x"
    assert SpyChatModel.last_kwargs["model"] == "m-1"


def test_a_hanging_model_is_given_up():
    # The real class, so a wrong name of an option is found too.
    chain = anthropic_factory.create_anthropic_classifier(api_key="sk-x", model="m-1")._chain
    llm = chain.steps[1].bound

    assert (llm.default_request_timeout, llm.max_retries) == (30, 4)


def test_does_not_set_temperature(monkeypatch):
    # Some newer models reject non default temperature values.
    monkeypatch.setattr(anthropic_factory, "ChatAnthropic", SpyChatModel)

    anthropic_factory.create_anthropic_classifier(api_key="sk-x", model="m-1")

    assert "temperature" not in SpyChatModel.last_kwargs
