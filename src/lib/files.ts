import type { WorkspaceFile } from "./types";

export const SEED_FILES: WorkspaceFile[] = [
  {
    name: "Dockerfile",
    lang: "dockerfile",
    body: `# Web service image — has a few issues to demonstrate linting
FROM node
MAINTAINER ops@example.com
WORKDIR app
ADD . /src
RUN apt-get update && apt-get install -y curl
COPY package.json .
RUN npm install
EXPOSE 3000
USER root
CMD npm start
`,
  },
  {
    name: "Dockerfile.prod",
    lang: "dockerfile",
    body: `# Clean multi-stage build
FROM golang:1.22-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /out/app ./cmd/server

FROM gcr.io/distroless/static:nonroot
COPY --from=build /out/app /app
EXPOSE 8080
USER nonroot
ENTRYPOINT ["/app"]
`,
  },
  {
    name: "docker-compose.yml",
    lang: "yaml",
    body: `services:
  web:
    build: .
    image: strata/web:1.4.0
    ports:
      - "8080:8080"
    depends_on:
      - db
    environment:
      DATABASE_URL: postgres://db:5432/app
  db:
    image: postgres:16-alpine
    volumes:
      - pgdata:/var/lib/postgresql/data
volumes:
  pgdata:
`,
  },
  {
    name: "deployment.yaml",
    lang: "yaml",
    body: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: strata-web
  namespace: prod
spec:
  replicas: 3
  selector:
    matchLabels:
      app: strata-web
  template:
    metadata:
      labels:
        app: strata-web
    spec:
      containers:
        - name: web
          image: strata/web:1.4.0
          ports:
            - containerPort: 8080
`,
  },
  {
    name: "broken.yaml",
    lang: "yaml",
    body: `# indentation + syntax problems to lint
service:
  name: api
\tregion: us-east-1
  ports: [80, 443
  tags:
    - edge   
`,
  },
];
