import app from "./app.js";

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0";

if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error(`PORT must be an integer between 1 and 65535; received "${process.env.PORT}"`);
}

app.listen(port, host, () => {
  console.info(`Job Board API listening on http://${host}:${port}`);
});
