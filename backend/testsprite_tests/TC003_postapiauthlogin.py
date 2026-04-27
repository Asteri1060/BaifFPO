import requests

BASE_URL = "http://localhost:5000/api"
TIMEOUT = 30

def test_postapiauthlogin():
    url = f"{BASE_URL}/auth/login"
    headers = {
        "Content-Type": "application/json"
    }
    payload = {
        "email": "testuser@example.com",
        "password": "TestPassword123!",
        "tenantId": "127"
    }

    try:
        response = requests.post(url, json=payload, headers=headers, timeout=TIMEOUT)
        response.raise_for_status()
    except requests.exceptions.RequestException as e:
        assert False, f"Request failed: {e}"

    assert response.status_code == 200, f"Expected status code 200 but got {response.status_code}"
    json_response = response.json()
    assert "accessToken" in json_response, "Response JSON does not contain 'accessToken'"
    assert "refreshToken" in json_response, "Response JSON does not contain 'refreshToken'"

test_postapiauthlogin()