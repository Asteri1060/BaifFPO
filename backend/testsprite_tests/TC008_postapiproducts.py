import requests

BASE_URL = "http://127.0.0.1:5000/api/v1"
TENANT_ID = "127"
TIMEOUT = 30

def authenticate_user(email: str, password: str, tenant_id: str):
    login_url = f"{BASE_URL}/auth/login"
    payload = {
        "email": email,
        "password": password,
        "tenantId": tenant_id
    }
    response = requests.post(login_url, json=payload, timeout=TIMEOUT)
    response.raise_for_status()
    tokens = response.json()
    assert "accessToken" in tokens and "refreshToken" in tokens
    return tokens["accessToken"]

def create_product(access_token: str, product_data: dict):
    url = f"{BASE_URL}/products"
    headers = {
        "Authorization": f"Bearer {access_token}"
    }
    response = requests.post(url, headers=headers, json=product_data, timeout=TIMEOUT)
    return response

def delete_product(access_token: str, product_id: str):
    url = f"{BASE_URL}/products/{product_id}"
    headers = {
        "Authorization": f"Bearer {access_token}"
    }
    # Assuming DELETE is allowed for product deletion; if not, skip cleanup or adapt accordingly
    response = requests.delete(url, headers=headers, timeout=TIMEOUT)
    return response

def test_postapiproducts():
    # Use a test user - this should be adjusted to an existing valid user in the system
    test_email = "testuser@example.com"
    test_password = "TestPass123!"
    
    access_token = authenticate_user(test_email, test_password, TENANT_ID)
    
    product_payload = {
        "name": "Test Product",
        "sku": "TESTSKU001",
        "unit": "KG",
        "initialStock": 100
    }
    
    product_id = None
    try:
        response = create_product(access_token, product_payload)
        assert response.status_code == 201, f"Expected 201, got {response.status_code}, body: {response.text}"
        json_resp = response.json()
        assert "productId" in json_resp, f"Response JSON missing productId: {json_resp}"
        product_id = json_resp["productId"]
    finally:
        if product_id:
            delete_response = delete_product(access_token, product_id)
            # Product deletion might return 204 No Content or 200 OK if implemented
            assert delete_response.status_code in (200, 204), f"Failed to delete product {product_id}"

test_postapiproducts()