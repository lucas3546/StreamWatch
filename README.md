![](img/logo1.png)

![.NET](https://img.shields.io/badge/.NET-10.0-512BD4)  ![Docker](https://img.shields.io/badge/Docker-Containerized-2496ED?logo=docker&logoColor=white) ![React](https://img.shields.io/badge/React-Frontend-61DAFB?logo=react&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?logo=postgresql&logoColor=white) ![Redis](https://img.shields.io/badge/Redis-Cache-DC382D?logo=redis&logoColor=white) ![AWS S3](https://img.shields.io/badge/S3-Storage-569A31?logo=amazon&logoColor=white) ![SignalR](https://img.shields.io/badge/SignalR-Realtime-512BD4?logo=dotnet) ![Nginx](https://img.shields.io/badge/Nginx-Reverse%20Proxy-009639?logo=nginx&logoColor=white) ![Hangfire](https://img.shields.io/badge/Hangfire-Background%20Jobs-FF6A00) ![Cloudflare](https://img.shields.io/badge/Cloudflare-Storage%20%26%20Security-F38020?logo=cloudflare&logoColor=white) ![Serilog](https://img.shields.io/badge/Serilog-Logging-2F2F2F) ![Seq](https://img.shields.io/badge/Seq-Logging-2F2F2F)

**StreamWatch** is a real-time synchronized media watching platform. It allows users to create rooms, synchronize video playback, and watch content together in real time using **SignalR**.

The platform supports third-party media synchronization (such as **YouTube**) as well as
temporary user-uploaded media via **S3 providers**.

---
## Table of Contents
- [Features](#features)
- [Video subtitles](#video-subtitles)
- [Architecture Diagram](#architecture-diagram)
- [Tech Stack](#tech-stack)
- [Production Deployment Guide](#production-deployment-guide)
- [Screenshots](#screenshots)
---
##  Features

- Real-time room-based media synchronization across multiple users
- YouTube video synchronization using shared playback state and timestamps
- **User-uploaded media support** via S3-compatible storage, including WebM (.webm) with VP8 or VP9 video
- Thumbnail generation using **FFmpeg** (video) and **libvips** (images/gifs)
- Public and private rooms with real-time chat
- **Rich chat features:**
  - Text messaging
  - Image sharing
  - Private messages (whispers)
- **Country flag resolution** based on user IP using the **MaxMind GeoIP database**
- Role-based authentication and authorization using JWT
- Secure session handling with refresh tokens stored in HTTP-only cookies
- User profiles with customizable profile pictures
- **Friend system** with:
  - Friend requests
  - Room invitations
  - Real-time notifications
- User and room reporting system
- Moderation tools for abuse prevention

---
## Video subtitles

Choose **Add subtitles** during video upload or use the subtitle action on an existing video in Storage or the room and playlist video picker. Each uploaded video supports one replaceable SubRip (SRT), WebVTT, ASS or SSA file. The default limit is 5 MiB. Uploads in UTF-8, UTF-16, Windows-1252 and ISO-8859-1 are stored as UTF-8. The stored file counts toward account storage and expires with the video after 24 hours. Replacing it does not extend that deadline.

Vidstack displays VTT and parses SRT directly into timed cues. Upload standard SRT timestamps such as `00:00:01,125 --> 00:00:03,456` with blank lines between cues. The subtitle format is retained. Multiline text and basic emphasis are supported, while custom fonts, colors and positioning can vary. For ASS and SSA the player loads JASSUB on demand for positioned text, karaoke and effects. Missing fonts can change the appearance. Embedded attachments and very complex styles are rejected. A bundled fallback font is available. Browsers without the required worker and canvas support use Vidstack's basic rendering, which drops advanced overrides. Native fullscreen and picture-in-picture may omit custom overlays.

Subtitles start enabled. The CC button saves each viewer's preference in that browser. A change to an attachment appears on the next join, reconnect or video selection. Existing cached playlist entries created before this feature need to be added again to associate them with a video ID. YouTube playback is unchanged.

### Account storage API

Use bearer authentication. Complete `POST /v1/AccountStorage/prepare-upload`, the presigned video PUT and `POST /v1/AccountStorage/set-uploaded` first. Only the owner can finalize a pending video or edit subtitles on an uploaded, unexpired video. A failed attachment can be retried using the finalized video GUID.

| Method and route | Behavior |
|---|---|
| `POST /v1/AccountStorage/upload-subtitle/{mediaId}` | Multipart form with required `file`, optional `language` (e.g. en-US) and `label`. Returns 200 with the attached or replaced subtitle. |
| `DELETE /v1/AccountStorage/remove-subtitle/{mediaId}` | Returns 200 even if there was no subtitle. Keeps the video. |
| `GET /v1/AccountStorage/overview` and `GET /v1/AccountStorage/full-overview/{accountId}` | Each item includes nullable `subtitle`. The latter requires moderation privileges. Total usage includes subtitles. |
| `DELETE /v1/AccountStorage/remove/{mediaId}` | Removes the video, thumbnail and associated subtitle. |

Example upload and successful response

```sh
curl -H "Authorization: Bearer $TOKEN" -F file=@English.ass -F language=en -F label=English "$API/v1/AccountStorage/upload-subtitle/$MEDIA_ID"
```

```json
{
  "subtitleId": "8d5853ab-32ff-465a-ad17-48d85a97fac6",
  "fileName": "English.ass",
  "url": "https://media.example.org/subtitles/922fdc60-1f66-480f-863c-43fd349b655c/def.ass",
  "format": "ass",
  "language": "en",
  "label": "English",
  "size": 48216
}
```

Invalid input and quota failures return 400, missing authentication returns 401, and missing or inaccessible videos return 404. A proxy may reject oversized requests with 413. See the development Swagger UI for request schemas and problem details.

SignalR sends `mediaId` for local playlist items and a nullable `subtitle` containing only `url`, `format`, `language` and `label` in `RoomJoined` and video changes through `RoomVideoStateUpdated`. Timing updates omit the descriptor.

### Subtitle deployment and testing

Apply the updated idempotent PostgreSQL script in step 6 before deploying the API. Set `Storage__MaxSubtitleBytes` for a lower server limit if needed. The picker caps files at 5 MiB. Allow cross-origin GET from the app origin on the public media bucket or CDN. Subtitle URLs, like video URLs, remain accessible to anyone with the link even for private rooms. Serve the Vite worker, WASM (`application/wasm`) and font assets from the app origin. Allow these in the deployment's content security policy.

Hangfire handles deletion and hourly expiry. Configure a two-day bucket expiration rule for the `subtitles/` prefix to recover orphaned objects if job scheduling fails. Keep this longer than the maximum video lifetime.

Run `dotnet test --solution StreamWatch.sln` with .NET 11. Set `STREAMWATCH_TEST_POSTGRES` to a disposable PostgreSQL connection string to run the database lifecycle test in a temporary schema. Run `node --test tests/*.test.mjs` and `npm run build` from `src/frontend`.

## Room titles

`POST /v1/Rooms/create` and `PUT /v1/Rooms/update` accept an optional `title`. A custom title must be 4–40 characters after trimming. Omitting the field or sending null, an empty string, or whitespace enables automatic titles. On update, this immediately restores the current video's title.

Automatic titles follow the playlist title for YouTube and local videos. Local playlist titles use the stored filename. YouTube uses its existing video ID fallback when metadata is unavailable. If the playlist item has no title, the room displays “Untitled room.”

Redis stores the effective `title` and `isTitleAutomatic` flag. Existing rooms keep their titles as custom. SignalR includes both fields in `RoomJoined`, `RoomUpdated`, and video changes through `RoomVideoStateUpdated`. Ordinary playback updates omit both fields.

##  Architecture Diagram
![](img/archdiagram.png)

---
## Tech Stack
### Frontend
- React
- Vite
- Tailwind CSS
### Backend
- .NET / ASP.NET Core
- ASP.NET Identity
- SignalR (WebSockets)
- Hangfire (background jobs)
### Database
- PostgreSQL
- Entity Framework Core
- pgAdmin
### Caching & Realtime
- Redis Stack
- Redis OM
- Redis Insight
### Storage
- S3-compatible object storage (S3, Cloudflare R2)
### Observability
- Serilog
- Seq
### Infrastructure
- Docker / Docker Compose
- Nginx (reverse proxy)

---
# Production Deployment Guide

## Prerequisites

Before deploying the application, make sure you have the following tools installed on your server.
### Docker & Docker Compose

Docker is required to run all services (API, database, nginx, etc.) in containers.
- Install Docker:  
    [https://docs.docker.com/engine/install/](https://docs.docker.com/engine/install/)

---
### Node.js & NVM

The frontend build uses **Vite**, which requires Node.js.  
- Install NVM:  
    https://github.com/nvm-sh/nvm#installing-and-updating
    
After installing NVM, install Node.js:

`nvm install --lts nvm use --lts`

---
## Production Setup Steps

### 1. Clone the repository

`git clone https://github.com/lucas3546/StreamWatch.git`

---
### 2. Build the frontend

Navigate into the project and install frontend dependencies:

`cd StreamWatch`
`cd src/frontend npm install`

Build the frontend for production:

`npx vite build`

This will generate the production-ready frontend files

Go back to the project root:

`cd ../../`

---
### 3. Configure environment variables

Edit the `.env` file in the project root with your credentials:

`nano .env`

Save and close the file.

---
### 4. Configure Nginx domains

Edit the Nginx configuration file:

`nano default.conf`

Replace the following placeholders:

`server_name example.com www.example.com;`

With your real domain, example:

`server_name streamwatch.cc www.streamwatch.cc;`

---
### 5. Add SSL certificates

Place your SSL certificate files in the **project root directory**:

`cert.pem key.pem`

These files are required for HTTPS and are referenced by `default.conf`.

---
### 6. Start PostgreSQL and run database migrations

Start only the PostgreSQL service:

`docker compose up postgres`

Apply the schema migration:

`docker exec -i streamwatch-postgres-1 psql -v ON_ERROR_STOP=1 -U postgres -d pgdb < src/backend/StreamWatch.Infraestructure/migration.sql`

---
### 7. Start all services

Finally, start the full application stack:

`docker compose up -d`

---
### Default accounts

After the first startup, the application automatically creates the following default accounts:

| Role       | Email                   | Password          |
|------------|-------------------------|-------------------|
| Admin      | admin@streamwatch.cc    | Administrator1!  |
| Moderator | mod@streamwatch.cc      | Moderator1!      |

These credentials are intended for initial setup, change the passwords after the first login.

---
# Screenshots

Here are some screenshots of the site, including the moderation views.
### Main Page, rooms ordered by creation time
![](img/1.png)

### Room view for the leader (Admin role)
![](img/2.png)

### Room view for a user (User role)
![](img/3.png)

### Room playlist, add content from YouTube or local media
![](img/4.png)

### Invite friends to a room
![](img/5.png)

### User storage
![](img/6.png)

### Friend list
![](img/7.png)

### Friend request
![](img/8.png)

### Report user and report room
![](img/9.png)

### Report details view
![](img/10.png)

### Ban user (by account and IP address)
![](img/11.png)
