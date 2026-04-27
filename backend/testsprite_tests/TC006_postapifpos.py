import requests

BASE_URL = "http://localhost:5000/api"
TENANT_ID = "127"
TIMEOUT = 30

def test_postapifpos():
    # First, register a user to get credentials for login
    register_url = f"{BASE_URL}/auth/register"
    register_payload = {
        "email": "testuser_fpo@example.com",
        "password": "StrongPass!123",
        "phone": "+911234567890",
        "tenantId": TENANT_ID
    }
    register_resp = requests.post(register_url, json=register_payload, timeout=TIMEOUT)
    assert register_resp.status_code == 201, f"User registration failed: {register_resp.text}"
    register_data = register_resp.json()
    user_id = register_data.get("userId")
    assert user_id, "UserId missing in registration response"
    otp_sent = register_data.get("otpSent")
    assert otp_sent is True, "otpSent flag is not True in registration response"

    # Since OTP verification is needed before login, simulate OTP verification
    verify_otp_url = f"{BASE_URL}/auth/verify-otp"
    # For testing, assuming OTP is "123456" (in real environment this might be fetched or mocked)
    otp_payload = {
        "userId": user_id,
        "otp": "123456"
    }
    verify_otp_resp = requests.post(verify_otp_url, json=otp_payload, timeout=TIMEOUT)
    assert verify_otp_resp.status_code == 200, f"OTP verification failed: {verify_otp_resp.text}"
    verify_otp_data = verify_otp_resp.json()
    access_token = verify_otp_data.get("accessToken")
    refresh_token = verify_otp_data.get("refreshToken")
    assert access_token and refresh_token, "Tokens missing in OTP verification response"

    headers = {
        "Authorization": f"Bearer {access_token}",
        "X-Tenant-Id": TENANT_ID,
        "Content-Type": "application/json"
    }

    fpo_id = None

    try:
        # Create Farmer Producer Organization
        fpos_url = f"{BASE_URL}/fpos"
        fpo_payload = {
            "name": "Test Farmer Producer Org",
            "hindiName": "परीक्षण किसान उत्पादक संगठन",
            "adminId": user_id
        }
        fpo_resp = requests.post(fpos_url, json=fpo_payload, headers=headers, timeout=TIMEOUT)
        assert fpo_resp.status_code == 201, f"FPO creation failed: {fpo_resp.text}"
        fpo_data = fpo_resp.json()
        fpo_id = fpo_data.get("fpoId")
        assert fpo_id, "fpoId missing in FPO creation response"

    finally:
        if fpo_id:
            # Cleanup: delete the created FPO to maintain test isolation
            delete_url = f"{BASE_URL}/fpos/{fpo_id}"
            del_resp = requests.delete(delete_url, headers=headers, timeout=TIMEOUT)
            # Accept 200 or 204 for successful deletion
            assert del_resp.status_code in [200, 204], f"Failed to delete FPO with id {fpo_id}: {del_resp.text}"

test_postapifpos()
