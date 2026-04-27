
# TestSprite AI Testing Report(MCP)

---

## 1️⃣ Document Metadata
- **Project Name:** backend
- **Date:** 2026-04-21
- **Prepared by:** TestSprite AI Team

---

## 2️⃣ Requirement Validation Summary

#### Test TC001 postapiauthregister
- **Test Code:** [TC001_postapiauthregister.py](./TC001_postapiauthregister.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 39, in <module>
  File "<string>", line 28, in test_postapiauthregister
AssertionError: Expected status 201, got 404

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/e4fd79f8-bd5d-4fb2-9d38-387a0eb3f681/df4ae3e5-2814-4414-8c5a-42c4ed7c28a0
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC002 postapiauthverifyotp
- **Test Code:** [TC002_postapiauthverifyotp.py](./TC002_postapiauthverifyotp.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 49, in <module>
  File "<string>", line 19, in test_postapiauthverifyotp
AssertionError: Expected 201 Created, got 404

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/e4fd79f8-bd5d-4fb2-9d38-387a0eb3f681/82fbd644-8675-4b47-b650-1cb6df5bdba5
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC003 postapiauthlogin
- **Test Code:** [TC003_postapiauthlogin.py](./TC003_postapiauthlogin.py)
- **Test Error:** Traceback (most recent call last):
  File "<string>", line 19, in test_postapiauthlogin
  File "/var/lang/lib/python3.12/site-packages/requests/models.py", line 1024, in raise_for_status
    raise HTTPError(http_error_msg, response=self)
requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: http://localhost:5000/api/auth/login

During handling of the above exception, another exception occurred:

Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 28, in <module>
  File "<string>", line 21, in test_postapiauthlogin
AssertionError: Request failed: 400 Client Error: Bad Request for url: http://localhost:5000/api/auth/login

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/e4fd79f8-bd5d-4fb2-9d38-387a0eb3f681/08afc066-8cd6-42ca-8709-d9535ad3ef1a
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC004 postapishgs
- **Test Code:** [TC004_postapishgs.py](./TC004_postapishgs.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 39, in <module>
  File "<string>", line 16, in test_postapishgs
AssertionError: Login failed: {"success":false,"message":"Validation failed","errors":{"errors":[{"path":"mobile","message":"Invalid input: expected string, received undefined"}]}}

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/e4fd79f8-bd5d-4fb2-9d38-387a0eb3f681/25940ab8-ef5d-4819-9454-edfff0977007
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC005 getapishgsid
- **Test Code:** [TC005_getapishgsid.py](./TC005_getapishgsid.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 66, in <module>
  File "<string>", line 18, in test_get_shg_details_by_id
AssertionError: Login failed: {"success":false,"message":"Validation failed","errors":{"errors":[{"path":"mobile","message":"Invalid input: expected string, received undefined"}]}}

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/e4fd79f8-bd5d-4fb2-9d38-387a0eb3f681/55fb78eb-bcf8-4703-9561-880f643da295
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC006 postapifpos
- **Test Code:** [TC006_postapifpos.py](./TC006_postapifpos.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 68, in <module>
  File "<string>", line 17, in test_postapifpos
AssertionError: User registration failed: {"success":false,"message":"Can't find /api/auth/register on this server!","errors":{"stack":"Error: Can't find /api/auth/register on this server!\n    at C:\\Users\\Dinesh Nikam\\Desktop\\Innovative_Techhub\\BaifApp\\backend\\src\\app.ts:100:8\n    at Layer.handle [as handle_request] (C:\\Users\\Dinesh Nikam\\Desktop\\Innovative_Techhub\\BaifApp\\backend\\node_modules\\express\\lib\\router\\layer.js:95:5)\n    at trim_prefix (C:\\Users\\Dinesh Nikam\\Desktop\\Innovative_Techhub\\BaifApp\\backend\\node_modules\\express\\lib\\router\\index.js:328:13)\n    at C:\\Users\\Dinesh Nikam\\Desktop\\Innovative_Techhub\\BaifApp\\backend\\node_modules\\express\\lib\\router\\index.js:286:9\n    at param (C:\\Users\\Dinesh Nikam\\Desktop\\Innovative_Techhub\\BaifApp\\backend\\node_modules\\express\\lib\\router\\index.js:365:14)\n    at param (C:\\Users\\Dinesh Nikam\\Desktop\\Innovative_Techhub\\BaifApp\\backend\\node_modules\\express\\lib\\router\\index.js:376:14)\n    at Function.process_params (C:\\Users\\Dinesh Nikam\\Desktop\\Innovative_Techhub\\BaifApp\\backend\\node_modules\\express\\lib\\router\\index.js:421:3)\n    at next (C:\\Users\\Dinesh Nikam\\Desktop\\Innovative_Techhub\\BaifApp\\backend\\node_modules\\express\\lib\\router\\index.js:280:10)\n    at C:\\Users\\Dinesh Nikam\\Desktop\\Innovative_Techhub\\BaifApp\\backend\\node_modules\\express\\lib\\router\\index.js:646:15\n    at next (C:\\Users\\Dinesh Nikam\\Desktop\\Innovative_Techhub\\BaifApp\\backend\\node_modules\\express\\lib\\router\\index.js:265:14)","error":{"statusCode":404,"status":"fail","isOperational":true}}}

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/e4fd79f8-bd5d-4fb2-9d38-387a0eb3f681/ddee58ca-6c51-403a-8a9f-7ef74423f82f
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC007 postapisyncpush
- **Test Code:** [TC007_postapisyncpush.py](./TC007_postapisyncpush.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 61, in <module>
  File "<string>", line 25, in postapisyncpush
  File "<string>", line 16, in login_get_token
  File "/var/lang/lib/python3.12/site-packages/requests/models.py", line 1024, in raise_for_status
    raise HTTPError(http_error_msg, response=self)
requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: http://localhost:5000/api/auth/login

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/e4fd79f8-bd5d-4fb2-9d38-387a0eb3f681/471d6345-fa93-4bef-9b47-0845527a98d9
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC008 postapiproducts
- **Test Code:** [TC008_postapiproducts.py](./TC008_postapiproducts.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 64, in <module>
  File "<string>", line 42, in test_postapiproducts
  File "<string>", line 15, in authenticate_user
  File "/var/lang/lib/python3.12/site-packages/requests/models.py", line 1024, in raise_for_status
    raise HTTPError(http_error_msg, response=self)
requests.exceptions.HTTPError: 400 Client Error: Bad Request for url: http://127.0.0.1:5000/api/v1/auth/login

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/e4fd79f8-bd5d-4fb2-9d38-387a0eb3f681/e1617fa2-0bd0-4858-be53-0d46b668b6d9
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC009 postapinotificationssend
- **Test Code:** [TC009_postapinotificationssend.py](./TC009_postapinotificationssend.py)
- **Test Error:** Traceback (most recent call last):
  File "<string>", line 18, in test_postapinotificationssend
AssertionError: Login failed with status 400

During handling of the above exception, another exception occurred:

Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 54, in <module>
  File "<string>", line 25, in test_postapinotificationssend
AssertionError: Authentication failed: Login failed with status 400

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/e4fd79f8-bd5d-4fb2-9d38-387a0eb3f681/964558cf-75e3-48cc-845a-7f23d4944e57
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---

#### Test TC010 postapiloans
- **Test Code:** [TC010_postapiloans.py](./TC010_postapiloans.py)
- **Test Error:** Traceback (most recent call last):
  File "/var/task/handler.py", line 258, in run_with_retry
    exec(code, exec_env)
  File "<string>", line 80, in <module>
  File "<string>", line 20, in test_postapiloans
AssertionError: Authentication failed: {"success":false,"message":"Validation failed","errors":{"errors":[{"path":"mobile","message":"Invalid input: expected string, received undefined"}]}}

- **Test Visualization and Result:** https://www.testsprite.com/dashboard/mcp/tests/e4fd79f8-bd5d-4fb2-9d38-387a0eb3f681/327fadba-27c0-452b-89e1-d4f9f46b7821
- **Status:** ❌ Failed
- **Analysis / Findings:** {{TODO:AI_ANALYSIS}}.
---


## 3️⃣ Coverage & Matching Metrics

- **0.00** of tests passed

| Requirement        | Total Tests | ✅ Passed | ❌ Failed  |
|--------------------|-------------|-----------|------------|
| ...                | ...         | ...       | ...        |
---


## 4️⃣ Key Gaps / Risks
{AI_GNERATED_KET_GAPS_AND_RISKS}
---