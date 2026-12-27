from langchain_anthropic import ChatAnthropic

from app.adapters.llm.langchain_classifier import LangChainTicketClassifier, build_ticket_chain


def create_anthropic_classifier(api_key: str, model: str) -> LangChainTicketClassifier:
    llm = ChatAnthropic(
        model=model,
        api_key=api_key,
        max_tokens=500,
        # Sorting shares its threads with the requests. A model that hangs must give them back.
        timeout=30,
        max_retries=4,
    )
    return LangChainTicketClassifier(build_ticket_chain(llm))
