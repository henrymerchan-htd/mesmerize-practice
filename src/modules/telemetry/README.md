# telemetry (Step 7)

Screen events -> validate against active session -> queue (SQS / LocalStack) -> store -> aggregate per item at session end -> plain-text evidence note.
Write-back must be idempotent (write record + marker check) with retries (backoff + jitter).
