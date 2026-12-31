# Two copies of Thyme: one for demo data, one for real data

Both live in your own Mac account, so there's no switching users.

| | Demo copy | Private copy |
| --- | --- | --- |
| Folder | `~/Documents/ThymeIsMoney` | `~/Documents/ThymePrivate` |
| Data | Made up | Your real banks |
| Address | http://localhost:3000 | http://localhost:3100 |
| Who works on it | You and Claude | Only you |
| Follows | Whatever is being worked on | The `main` branch, when you choose to update |

Each has its own sign-in, so you can have both open in the same browser.

## What keeps Claude out

A rule in Claude's settings on this Mac blocks it from the private folder, the
private database and the private address. It applies to every Claude Code session
in this account, in any project.

- The rule: `~/.claude/settings.json`
- The check it runs: `~/.claude/hooks/block-thyme-private.sh`

**It's a guard rail, not a lock.** It stops Claude opening your data by accident
or in the ordinary course of work. It works by recognising the folder's name, the
database's name and the port, so a command written in an unusual way could get
past it. Keep the folder name `ThymePrivate`, because another name isn't blocked.

To keep it effective:

- Run every private command in the Mac's own Terminal app, not in Claude.
- Don't let Claude control your screen while your private copy is open.
- Keep real figures out of chats, including screenshots and error messages.

## 1. Make your private copy

This downloads `main` from GitHub, so everything you want has to be there first.
Open Docker Desktop, then in Terminal:

```bash
git clone https://github.com/RaphaelMako/ThymeIsMoney.git ~/Documents/ThymePrivate
cd ~/Documents/ThymePrivate
scripts/thyme.sh setup-private
scripts/thyme.sh start
```

It asks for your Plaid client ID and production secret, and keeps them in
`.env` in that folder. Then sign up at http://localhost:3100 and link your banks.

To open it on another day, open Docker Desktop, then:

```bash
cd ~/Documents/ThymePrivate
scripts/thyme.sh start
```

## 2. Send an update to your private copy

1. Try the change with demo data at http://localhost:3000.
2. When you're happy, merge it into `main` and push it to GitHub.
3. In Terminal, press Control-C in the private copy's window, then:

   ```bash
   cd ~/Documents/ThymePrivate
   scripts/thyme.sh update
   scripts/thyme.sh start
   ```

`update` lists what changed and asks before installing. It backs up your data
first and never sends anything back.

## Good to know

- **Updates run on your real data.** The rule stops Claude opening your files,
  but code you install can still reach them. Read the changes first.
- **The repository is public.** Never commit `.env`, `backups/` or an export of
  your real transactions. The first two are already ignored.
- **Disconnect banks you stop using**, under Accounts on the dashboard. On a paid
  Plaid plan each connection is charged monthly until you do.
