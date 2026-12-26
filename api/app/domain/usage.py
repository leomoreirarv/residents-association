from dataclasses import dataclass


@dataclass(frozen=True)
class TokenUsage:
    """Model tokens of one or more calls. Input and output have different prices."""

    input_tokens: int = 0
    output_tokens: int = 0

    @property
    def total(self) -> int:
        return self.input_tokens + self.output_tokens
