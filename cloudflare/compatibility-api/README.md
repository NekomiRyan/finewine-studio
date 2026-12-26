# FineWine Compatibility API

Base URL: `https://finewine-compatibility-api.zhouryan16.workers.dev`

The app must post to this Worker URL. Posting to `finewineproject.app/submitReport` or `finewine.web.app/submitReport` returns `404` because Firebase Hosting only serves the website.

## Read reports

```sh
curl https://finewine-compatibility-api.zhouryan16.workers.dev/approvedReports
```

Response:

```json
{"reports":[],"hasMore":false}
```

Only the public performance fields are returned. Personal data is never exposed.

## Submit a report

The FineWine macOS app sends a `POST` request with the report JSON:

```sh
curl -X POST \
  https://finewine-compatibility-api.zhouryan16.workers.dev/submitReport \
  -H 'Content-Type: application/json' \
  --data '{
    "schemaVersion": 1,
    "fineWineVersion": "0.1.0",
    "game": "Arknights: Endfield",
    "macModel": "Mac15,7",
    "cpu": "Apple M4 Pro",
    "gpu": "Apple M4 Pro",
    "ramGB": 24,
    "avgFps": 58.4,
    "graphicsDriver": "DXMT",
    "d3dLevel": "D3D11",
    "durationSeconds": 60
  }'
```

Use `"avgFps": null` and `"d3dLevel": "unavailable"` when those values cannot be measured. A valid submission returns HTTP `201` with `{"status":"approved"}` and appears in `/approvedReports` immediately.
