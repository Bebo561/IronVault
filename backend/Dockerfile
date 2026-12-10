# Builds the IronVault API into a small container for Cloud Run.
#
#   docker build -t ironvault-api backend
#
# Stage 1: compile the Go program.
FROM golang:1.26 AS build
WORKDIR /src
# Download dependencies first, so Docker can reuse them when only code changes.
COPY go.mod go.sum ./
RUN go mod download
COPY . .
# CGO_ENABLED=0 makes a self-contained binary that runs on the tiny image below.
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /server ./cmd/server

# Stage 2: just the binary, on an image with no shell or package manager,
# running as a non-root user.
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /server /server
# Cloud Run sets PORT (8080 by default) and gives the service its Google
# credentials, so no key file is needed in the image.
ENV PORT=8080
EXPOSE 8080
ENTRYPOINT ["/server"]
