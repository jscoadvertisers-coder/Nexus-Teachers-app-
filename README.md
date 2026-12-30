# Nexus Teachers (complete)

One project: the teacher screen (`public/`), the cloud backend (`netlify/functions/api.js`)
and the settings (`netlify.toml`, `package.json`). Everything runs on Netlify.

## Set it up on Netlify (once)
1. Upload everything in this folder to a new GitHub repository (`nexus-teachers`), keeping the folders.
2. On netlify.com: **Add new site > Import an existing project > GitHub**, choose `nexus-teachers`, then **Deploy**.
3. In Netlify, open **Site configuration > Environment variables** and add:
   - Name: `TEACHER_KEY`
   - Value: a secret password of your choice (write it down). The teacher screen asks for it the first time.
4. Open **Deploys** and deploy again so the key takes effect.
5. Your site address looks like `https://something.netlify.app`. Open it: that is the teacher screen.

## Connect the ThinkPad
1. In the Nexus OS repository, open `overlay/etc/nexus/class.conf` and set `SERVER=` to your site address. Commit.
2. On the T420, use **Check for Updates**. Restart.
3. Open **Connect to Teacher**, type your name and the 6-digit code from the teacher screen, and press CONNECT.

## Using it
- **Add New Tab** creates a code (digits 0 to 8 only). Old tablets disconnect when a new code is made.
- **Connected tablets** shows who is online.
- **Message to the class** sends text to every connected tablet.
- **Lock / Unlock** covers or uncovers every tablet.

## Changing the app later
Edit files, upload them to GitHub, and Netlify rebuilds the site automatically.
Run `npm test` to check the backend.
