import requests

BASE_URL = "http://localhost:5000/api"
TIMEOUT = 30
TENANT_ID = "127"

def test_postapiauthverifyotp():
    # Step 1: Register a new user to get userId and otpSent
    register_url = f"{BASE_URL}/auth/register"
    register_payload = {
        "email": "testuser_verifyotp@example.com",
        "password": "StrongPass!123",
        "phone": "+911234567890",
        "tenantId": TENANT_ID
    }
    headers = {"Content-Type": "application/json"}
    try:
        register_resp = requests.post(register_url, json=register_payload, headers=headers, timeout=TIMEOUT)
        assert register_resp.status_code == 201, f"Expected 201 Created, got {register_resp.status_code}"
        register_data = register_resp.json()
        user_id = register_data.get("userId")
        otp_sent = register_data.get("otpSent")
        assert user_id, "userId missing in registration response"
        assert otp_sent is True, "otpSent flag should be True"
        
        # For the test, we assume OTP is '123456' (in real scenarios, would be obtained programmatically)
        otp = "123456"
        
        # Step 2: Verify OTP for the newly created user
        verify_otp_url = f"{BASE_URL}/auth/verify-otp"
        verify_payload = {
            "userId": user_id,
            "otp": otp
        }
        # Correct: no tenant header for verify-otp as per PRD
        otp_headers = {"Content-Type": "application/json"}
        verify_resp = requests.post(verify_otp_url, json=verify_payload, headers=otp_headers, timeout=TIMEOUT)
        assert verify_resp.status_code == 200, f"Expected 200 OK, got {verify_resp.status_code}"
        verify_data = verify_resp.json()
        access_token = verify_data.get("accessToken")
        refresh_token = verify_data.get("refreshToken")
        assert access_token and isinstance(access_token, str) and len(access_token) > 0, "Missing or invalid accessToken"
        assert refresh_token and isinstance(refresh_token, str) and len(refresh_token) > 0, "Missing or invalid refreshToken"
    finally:
        # Cleanup: delete the created user if there's a delete user endpoint (not specified in PRD)
        # Skipping delete since no API provided for user deletion in PRD
        pass

test_postapiauthverifyotp()
