# GitHub Pages setup

This notebook is a static website. It does not need Supabase or a Node server when deployed.

## Publish the site

1. Push the contents of this folder to a GitHub repository on the `main` branch.
2. In the repository, open **Settings > Pages**.
3. Under **Build and deployment**, choose **GitHub Actions**.
4. The workflow in `.github/workflows/pages.yml` publishes the site.

## Where memories and photos are saved

Memories, photo stickers, and emoji stickers are saved in the current browser's local storage. Photos are resized before saving. There is no app-imposed photo count limit, but browsers have a storage limit. If it fills, export a backup or remove some photos before adding more.

Use the gear button in the upper-right corner to open **Settings**. From there, choose **Export memories** to download a JSON backup, then **Import memories** on another device to copy the book and its photos there. GitHub Pages does not sync browser data between devices automatically.

## About the passcode

The passcode gate is only a visual/private-use barrier. Because GitHub Pages sends the JavaScript to every visitor, the passcode can be found by inspecting the site files. It does not secure the memories or make the site private.
