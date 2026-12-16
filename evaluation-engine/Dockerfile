FROM golang:1.24 AS actionlint-builder

RUN go install github.com/rhysd/actionlint/cmd/actionlint@v1.7.7

FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV ACTIONLINT_PATH=/usr/local/bin/actionlint

COPY --from=actionlint-builder /go/bin/actionlint /usr/local/bin/actionlint

COPY requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN useradd --create-home pipetrust

USER pipetrust

EXPOSE 8000

CMD ["python", "-m", "uvicorn", "api:app", "--host", "0.0.0.0", "--port", "8000"]
