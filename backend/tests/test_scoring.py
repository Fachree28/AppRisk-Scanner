import pytest


def test_risk_level_safe():
    from app.api.routes.scans import get_risk_level
    assert get_risk_level(10) == "SAFE"
    assert get_risk_level(25) == "SAFE"


def test_risk_level_warning():
    from app.api.routes.scans import get_risk_level
    assert get_risk_level(30) == "WARNING"
    assert get_risk_level(50) == "WARNING"
    assert get_risk_level(69) == "WARNING"


def test_risk_level_danger():
    from app.api.routes.scans import get_risk_level
    assert get_risk_level(70) == "DANGER"
    assert get_risk_level(100) == "DANGER"
