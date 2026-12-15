"""Safe service-boundary errors; never include provider messages or connection strings."""

from fastapi import HTTPException


class SupportServiceError(HTTPException):
    def __init__(self, status_code: int, code: str, message: str):
        super().__init__(status_code=status_code, detail=message)
        self.code = code
