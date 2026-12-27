from app.application.ports import ClassifierAnswer, TicketClassifier
from app.application.token_budget import TokenBudget
from app.domain.errors import ClassificationFailed


class ClassifyTicket:
    """Use case: ask the model about one ticket text, within the token budget."""

    def __init__(self, classifier: TicketClassifier, budget: TokenBudget) -> None:
        self._classifier = classifier
        self._budget = budget

    def execute(self, text: str, user: str) -> ClassifierAnswer:
        """Raises DailyLimitReached before the model is called, or ClassificationFailed."""
        with self._budget.spend(user) as spending:
            try:
                answer = self._classifier.classify(text)
            except ClassificationFailed as error:
                spending.usage = error.usage
                raise
            spending.usage = answer.usage
        return answer
