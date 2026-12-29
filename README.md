# StudyBoard

A responsive student planner for tracking assignments, deadlines, subjects and focus sessions.

Live site: [studyboardhq.vercel.app](https://studyboardhq.vercel.app/)

## Features

- Home dashboard with task counts, weekly progress and upcoming assignments
- Task creation, editing, completion and deletion
- Subject management and monthly calendar
- Focus timer with a scrolling duration picker
- Light and dark themes, animated navigation and reduced-motion support
- Screenshot assistant that reads assignment images in the browser and suggests task details for review
- Classroom coursework JSON import with keyword-based possible-test labels
- StudyBoard favicon, Apple Touch icon and web app manifest

## Run locally

Serve this directory with any static web server. For example:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000.

## Data and limitations

Tasks, subjects and preferences are stored in the browser's local storage. They do not sync between devices. Screenshot recognition uses Tesseract.js and downloads its runtime and language data when first used. Review extracted dates and titles before saving.

Live Google Classroom synchronization and AI classification are not implemented. JSON import and keyword matching are available.

## Deployment

The site is a static HTML, CSS and JavaScript project deployed on Vercel. App icons and the manifest are included in the repository root.
