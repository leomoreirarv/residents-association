from langchain_anthropic import ChatAnthropic

from app.adapters.llm.langchain_classifier import LangChainTicketClassifier, build_ticket_chain


def create_anthropic_classifier(api_key: str, model: str) -> LangChainTicketClassifier:
    llm = ChatAnthropic(model=model, api_key=api_key, max_tokens=500)
    return LangChainTicketClassifier(build_ticket_chain(llm))
