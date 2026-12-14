import math
import os
import re

from dataclasses import dataclass, field
from urllib.parse import urlsplit


@dataclass(frozen=True, slots=True)
class CardanoConfig:
    api_token: str = field(repr=False)

    base_url: str = "http://127.0.0.1:3005"

    connect_timeout: float = 10.0

    read_timeout: float = 60.0

    submission_timeout: float = 600.0

    def __post_init__(self) -> None:

        if (
            not isinstance(self.api_token, str)
            or not re.fullmatch(
                r"[0-9a-f]{64}",
                self.api_token,
            )
        ):
            raise ValueError(
                "Invalid Cardano API token"
            )

        url = urlsplit(self.base_url)

        if (
            url.scheme != "http"
            or url.hostname != "127.0.0.1"
            or url.port is None
            or url.username is not None
            or url.password is not None
            or url.path not in ("", "/")
            or url.query
            or url.fragment
        ):
            raise ValueError(
                "Cardano service must use a local HTTP URL"
            )

        for timeout in (
            self.connect_timeout,
            self.read_timeout,
            self.submission_timeout,
        ):
            if (
                isinstance(timeout, bool)
                or not isinstance(timeout, (int, float))
                or not math.isfinite(timeout)
                or timeout <= 0
            ):
                raise ValueError(
                    "Invalid Cardano timeout configuration"
                )

        object.__setattr__(
            self,
            "base_url",
            self.base_url.rstrip("/"),
        )

    @classmethod
    def from_env(cls) -> "CardanoConfig":

        return cls(
            api_token=os.environ.get(
                "CARDANO_API_TOKEN",
                "",
            ),
            base_url=os.environ.get(
                "CARDANO_API_URL",
                "http://127.0.0.1:3005",
            ),
            connect_timeout=float(
                os.environ.get(
                    "CARDANO_CONNECT_TIMEOUT",
                    "10",
                )
            ),
            read_timeout=float(
                os.environ.get(
                    "CARDANO_READ_TIMEOUT",
                    "60",
                )
            ),
            submission_timeout=float(
                os.environ.get(
                    "CARDANO_SUBMISSION_TIMEOUT",
                    "600",
                )
            ),
        )
