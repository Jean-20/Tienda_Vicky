from datetime import datetime, timezone
import pytest
from pydantic import ValidationError
from app.cards import DemoCard


def card_data():
    return dict(token='demo_visa_4242', holder='Usuario Prueba', month=12, year=datetime.now(timezone.utc).year + 1)


def test_card_metadata_only():
    data = DemoCard(**card_data()).model_dump()
    assert 'cvv' not in data and 'number' not in data


@pytest.mark.parametrize('extra', [{'cvv': '123'}, {'number': '4242424242424242'}, {'token': 'real_card'}])
def test_rejects_sensitive_or_real_card_inputs(extra):
    with pytest.raises(ValidationError):
        DemoCard(**{**card_data(), **extra})


def test_rejects_invalid_expiry():
    with pytest.raises(ValidationError):
        DemoCard(**{**card_data(), 'month': 13})
    with pytest.raises(ValidationError):
        DemoCard(**{**card_data(), 'year': datetime.now(timezone.utc).year - 1})
