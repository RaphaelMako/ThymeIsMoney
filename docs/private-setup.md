# Two copies of Thyme: one for demo data, one for real data

| | Demo copy | Private copy |
| --- | --- | --- |
| Mac account | A new standard account, where Claude works | Your own account, without Claude |
| Data | Made up | Your real banks |
| Address | http://localhost:3000 | http://localhost:3100 |
| Follows | Whatever is being worked on | The `main` branch, when you choose to update |

macOS keeps the two accounts' files apart. A standard account can't open your
Documents or Library folders, which is where the private copy and its database
live. The rest of your home folder isn't all closed off, so keep Thyme in
Documents.

## 1. Make the account for Claude

Everything here needs to be on `main` in GitHub first. If a demo copy is already
running in your own account, stop it so the two don't clash: press Control-C in
its window, then run `docker stop thyme-postgres`.

1. System Settings > Users & Groups > Add User. Choose **Standard**, not
   Administrator, and give it a different password from yours.
2. Log in to the new account.
3. Install [Node](https://nodejs.org) if `node -v` doesn't work there. The
   installer asks for your own account's password. Type it yourself; don't give
   it to Claude.
4. Open Docker Desktop and wait until it's running.
5. In Terminal:

   ```bash
   git clone https://github.com/RaphaelMako/ThymeIsMoney.git ~/Documents/ThymeIsMoney
   cd ~/Documents/ThymeIsMoney
   scripts/thyme.sh setup-demo
   npm run dev
   ```

6. Sign up at http://localhost:3000 with a made-up email, then in a second
   Terminal window:

   ```bash
   cd ~/Documents/ThymeIsMoney
   scripts/thyme.sh load-demo
   ```

7. Open the Claude app, sign in, and open that folder. Don't sign in to iCloud
   or your browser accounts here.

## 2. Make your private copy

In your own account, in Terminal, not through Claude:

```bash
git clone https://github.com/RaphaelMako/ThymeIsMoney.git ~/Documents/ThymePrivate
cd ~/Documents/ThymePrivate
scripts/thyme.sh setup-private
scripts/thyme.sh start
```

It asks for your Plaid client ID and production secret, and keeps them in
`.env` in that folder. Then sign up at http://localhost:3100 and link your banks.

Once Claude works from the other account, stop using Claude Code and Remote
Control in this one. Anything run by Claude here has the same access you do. The
script refuses to touch the private copy when Claude runs it, but that's a
reminder, not a lock. The separate account is the lock.

## 3. Send an update to your private copy

1. Try the change with demo data in Claude's account.
2. When you're happy, merge it into `main` on GitHub.
3. In your own account, press Control-C in Thyme's window, then:

   ```bash
   cd ~/Documents/ThymePrivate
   scripts/thyme.sh update
   scripts/thyme.sh start
   ```

`update` lists what changed and asks before installing. It backs up your data
first and never sends anything back.

## Good to know

- **Updates run on your real data.** Separate accounts stop Claude reading your
  files, but code you install can still reach them. Read the changes first.
- **The repository is public.** Never commit `.env`, `backups/` or an export of
  your real transactions. The first two are already ignored.
- **Keep figures out of chats.** Screenshots and error messages can include them.
- **Disconnect banks you stop using**, under Accounts on the dashboard. On a paid
  Plaid plan each connection is charged monthly until you do.
