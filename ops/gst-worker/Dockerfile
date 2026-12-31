ARG BASE_IMAGE=auditiq-server:latest
FROM ${BASE_IMAGE}
USER root
RUN apk add --no-cache xvfb x11vnc
COPY start.sh /usr/local/bin/start-gst
USER appuser
ENV DISPLAY=:87
ENTRYPOINT ["sh", "/usr/local/bin/start-gst"]
