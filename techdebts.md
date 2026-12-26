1. Currently client is responsible to vefiry the upload completion. If browser closed after upload then the file will be in pending state eventhough file uploaded successfully to s3.
* Implement s3 triggure which will call your backend and update the database.

2. OCR is not implemented in this yet. We are using vision LLM for doing the OCR thing