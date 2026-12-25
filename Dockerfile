# syntax=docker/dockerfile:1
#
# Ghostmaxxing local fuzzer: a web page (scripts-dev/localfuzzer) around the
# Ghostyle fuzzer (scripts-dev/ghostyle-fuzz.cjs). Upload a video, get an
# assessment and the Ghostyles a few hours later. Nothing leaves the machine.
#
# Recognition models: face-api is in the repository. YuNet and SFace are in the
# image, from OpenCV Zoo, with their licences in docker/licences/. The files of
# InsightFace are for non-commercial research only: they are not in the image.
# The person downloads them from the page, and they go to the data volume.
#
#   docker run -d --name ghostmaxxing -p 127.0.0.1:11111:11111 --shm-size=1g \
#     --stop-timeout 120 -v ghostmaxxing-data:/data ghcr.io/vecna/ghostmaxxing:latest
#   open http://localhost:11111
#
# Multi-arch (linux/amd64, linux/arm64): Node, ffmpeg and Playwright's Chromium
# exist natively for both, so Apple Silicon runs it without emulation.
# Documentation: docs-src/en/maintain-ghostyle-fuzzer.body.html.

ARG NODE_VERSION=24

# onnxruntime-web runs YuNet, SFace and InsightFace in Chromium. It is a
# development dependency of 91 MB. The image needs three of its files, at the
# version and with the checksum of the lockfile. They are the same on each
# architecture.
FROM --platform=$BUILDPLATFORM node:${NODE_VERSION}-bookworm-slim AS onnxruntime
WORKDIR /src
COPY package.json package-lock.json ./
RUN set -eux; \
    npm ci --ignore-scripts --no-audit --no-fund; \
    mkdir -p /onnxruntime-web/dist; \
    cd node_modules/onnxruntime-web; \
    cp package.json /onnxruntime-web/; \
    cp dist/ort.wasm.min.mjs dist/ort-wasm-simd-threaded.mjs dist/ort-wasm-simd-threaded.wasm /onnxruntime-web/dist/

FROM node:${NODE_VERSION}-bookworm-slim

# NPM_CONFIG_SCRIPT_SHELL=/bin/bash: bash replaces itself with the script's
# command (dash, Debian's sh, does not), so the process chain is
# tini → npm → node and docker stop's SIGTERM reaches the server, which lets
# the running trial finish and the job resume on the next start.
# NPM_CONFIG_OMIT=dev: any npm install/ci in the image installs package.json
# "dependencies" only (what `npm run localfuzzer` needs), never the
# devDependencies used to test and rebuild the website.
# RECOGNITION_MODELS_DIR: where the page puts the model files that the person
# downloads. It is in the volume, thus they stay with a new container.
ENV DEBIAN_FRONTEND=noninteractive \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_SCRIPT_SHELL=/bin/bash \
    NPM_CONFIG_OMIT=dev \
    LOCALFUZZER_HOST=0.0.0.0 \
    LOCALFUZZER_PORT=11111 \
    LOCALFUZZER_DATA=/data \
    RECOGNITION_MODELS_DIR=/data/models

# ffmpeg/ffprobe read the videos; zip packs the downloads; tini is PID 1 and
# forwards docker stop's SIGTERM so a running job stops after its trial;
# setpriv (util-linux) lets the entrypoint drop from root to 'node'.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg zip tini util-linux ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Only package.json "dependencies" (the fuzzer's one dependency,
# @playwright/test, at the version of the lockfile), plus Playwright's headless
# Chromium and its system libraries. The website's dev tooling (vitest, jsdom,
# canvas, jsdoc, ...) is in devDependencies and is not installed. The manifests
# are copied first so this layer is rebuilt only when they change.
WORKDIR /app
COPY package.json package-lock.json ./
RUN set -eux; \
    npm ci --omit=dev --no-audit; \
    npx playwright install --with-deps --only-shell chromium; \
    rm -rf /var/lib/apt/lists/* /root/.npm /root/.cache; \
    chmod -R a+rX "$PLAYWRIGHT_BROWSERS_PATH"

# The same addresses and SHA-256 as in scripts-dev/recognition-models/models.lock.json
# (tests/unit/recognition-models.test.js compares them). ADD gives its --chmod
# also to a folder that it makes: the folder must be there before.
RUN mkdir -p scripts-dev/recognition-models/assets
COPY --from=onnxruntime /onnxruntime-web node_modules/onnxruntime-web
ADD --chmod=644 --checksum=sha256:8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4 \
    https://media.githubusercontent.com/media/opencv/opencv_zoo/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/face_detection_yunet/face_detection_yunet_2023mar.onnx \
    scripts-dev/recognition-models/assets/yunet.onnx
ADD --chmod=644 --checksum=sha256:0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79 \
    https://media.githubusercontent.com/media/opencv/opencv_zoo/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/face_recognition_sface/face_recognition_sface_2021dec.onnx \
    scripts-dev/recognition-models/assets/sface.onnx

COPY --chown=root:root . .
RUN chmod 0755 docker/entrypoint.sh \
 && mkdir -p /data && chown node:node /data \
 && node scripts-dev/ghostyle-fuzz.cjs --version \
 && setpriv --reuid=node --regid=node --init-groups node --input-type=module -e "import { checkModels } from './scripts-dev/recognition-models/models.mjs'; checkModels('yunet-sface')" \
 && /usr/bin/tini --version && setpriv --version && ffprobe -version >/dev/null && zip -v >/dev/null \
 && test -n "$(find "$PLAYWRIGHT_BROWSERS_PATH" -maxdepth 1 -name 'chromium_headless_shell-*')"

LABEL org.opencontainers.image.title="ghostmaxxing local fuzzer" \
      org.opencontainers.image.description="Upload a video, search Ghostyles against one or more recognition models locally, download the assessment and the Ghostyles." \
      org.opencontainers.image.source="https://github.com/vecna/ghostmaxxing" \
      org.opencontainers.image.documentation="https://ghostmaxxing.vecna.eu/docs/guides/localfuzzer.html"

VOLUME ["/data"]
EXPOSE 11111
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:11111/api/info').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

ENTRYPOINT ["/usr/bin/tini", "--", "/app/docker/entrypoint.sh"]
CMD ["npm", "run", "localfuzzer"]
