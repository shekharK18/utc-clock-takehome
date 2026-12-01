FROM node:24-alpine AS test
WORKDIR /app
COPY server.mjs server.test.mjs ./
USER node
RUN node --test server.test.mjs

FROM node:24-alpine
WORKDIR /app
COPY --from=test /app/server.mjs ./
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
