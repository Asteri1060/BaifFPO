import requests
import uuid

BASE_URL = "http://127.0.0.1:5000/api/v1"
TENANT_ID = "127"
TIMEOUT = 30

def test_postapiloans():
    # Step 1: Authenticate user via password login to get accessToken
    auth_url = f"{BASE_URL.replace('/api/v1', '')}/api/auth/login"
    login_payload = {
        "email": "testuser@example.com",
        "password": "TestPassword123!",
        "tenantId": TENANT_ID
    }
    try:
        auth_resp = requests.post(auth_url, json=login_payload, timeout=TIMEOUT)
    except Exception as e:
        assert False, f"Authentication request failed: {e}"
    assert auth_resp.status_code == 200, f"Authentication failed: {auth_resp.text}"
    auth_data = auth_resp.json()
    access_token = auth_data.get("accessToken")
    assert access_token, "No accessToken received after login"

    headers = {
        "Authorization": f"Bearer {access_token}",
        "X-Tenant-Id": TENANT_ID,
        "Content-Type": "application/json"
    }

    loan_url = f"{BASE_URL}/loans"

    # Prepare loan application payload
    idempotency_key = str(uuid.uuid4())
    # Assuming a placeholder applicantId, we create a dummy SHG or user if needed,
    # but as no resource creation instruction is specified here, we use a sample applicantId.
    # If applicantId invalid, test would fail, but assuming 'applicantId' is a valid existing id.
    # To avoid errors, we create a dummy user by registration and use that user as applicantId.

    # Register a user to get applicantId
    register_url = f"{BASE_URL.replace('/api/v1', '')}/api/auth/register"
    user_data = {
        "email": f"applicant_{uuid.uuid4().hex[:8]}@example.com",
        "password": "TestPassword123!",
        "phone": "9999999999",
        "tenantId": TENANT_ID
    }
    try:
        reg_resp = requests.post(register_url, json=user_data, timeout=TIMEOUT)
    except Exception as e:
        assert False, f"Registration request failed: {e}"
    assert reg_resp.status_code == 201, f"Registration failed: {reg_resp.text}"
    reg_resp_json = reg_resp.json()
    applicant_id = reg_resp_json.get("userId")
    assert applicant_id, "No userId received on registration"

    # Cleanup function to delete user if API allows (not documented), if not then ignore

    # Loan application payload
    loan_payload = {
        "applicantId": applicant_id,
        "amount": 5000,
        "termMonths": 12,
        "idempotencyKey": idempotency_key,
        "requestType": "LOAN"
    }

    # Send loan application - expect 201 with loanRequestId and status PENDING
    try:
        loan_resp = requests.post(loan_url, headers=headers, json=loan_payload, timeout=TIMEOUT)
    except Exception as e:
        assert False, f"Loan application request failed: {e}"

    assert loan_resp.status_code == 201, f"Expected 201, got {loan_resp.status_code}, response: {loan_resp.text}"

    loan_resp_json = loan_resp.json()
    assert "loanRequestId" in loan_resp_json, "Response missing loanRequestId"
    assert loan_resp_json.get("status") == "PENDING", f"Expected status PENDING, got {loan_resp_json.get('status')}"

test_postapiloans()