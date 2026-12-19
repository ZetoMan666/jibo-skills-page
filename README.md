# Jibo Skills page upgrade

A new look and a few useful tools for the Skills page that Jibo serves at `http://<robot ip>:8779`.

![The upgraded Skills page](screenshot.png)

## What you get

- **New look:** dark star field, glowing headings and clearer Launch and Stop buttons.
- **Robot Status:** your robot's name, with live temperatures, fan, battery, motors and faults. It only reads; it never sends Jibo a command.
- **A list that keeps itself current:** it refreshes every 3 seconds, so a skill that has stopped no longer looks like it is running.
- **Debug Log:** while a skill runs, its console messages and errors show on the page, with a line to run JavaScript in the skill.

**Only the web page changes.** No skill is added, edited or removed, and no service or setting is touched. The original page is backed up on the robot first, and one command puts it back.

## What you need

- A Jibo with **root SSH access**, and its root password. This patch does not unlock a robot.
- The Skills page already opening at `http://<robot ip>:8779`, with the computer and Jibo on the same network.
- **No exact version is needed.** The patch looks at how your Skills page is built, not at its version number. It is tested on robots whose Skills page shows v16.0.0 and v12.0.4. Run `check` to see whether yours fits: it changes nothing.
- Windows 10 or 11, macOS or Linux, and an up-to-date browser.

## Install

1. Download this repository (**Code > Download ZIP**) and unzip the whole folder.
2. Run **check**. It looks at your robot and changes nothing.
3. If it ends with `OK: ready.`, run **apply**.
4. Reload `http://<robot ip>:8779`. Jibo does not need a reboot.

**Windows:** double-click `Jibo_Skills_Page.bat`, type Jibo's IP address, then `check`. Run it again and type `apply`.

**macOS or Linux:** open a terminal in the folder.

```sh
sh jibo-skills-page.sh <robot ip> check
sh jibo-skills-page.sh <robot ip> apply
```

The first time, SSH asks whether you trust the robot: type `yes`. Then type the root password. Nothing shows while you type it.

A good install ends with `DONE: the new Skills page is installed.`

## Good to know

- **While a skill runs, the list shows only that skill.** Your other skills are still there. Press **Stop** to see the full list again.
- **Keep only one Skills page open per robot.** If the Debug Log keeps saying `disconnected: trying again in 4 s`, close the page in your other tabs, browsers and computers.
- The Debug Log uses the robot's single debugger connection. Press **Hide** or **Use DevTools** on the log to free it for another tool.
- Anyone on your network can open the Skills page, as before. Keep Jibo on a network you trust.

## Update from an earlier version

Download the new version and run `apply` again. Your first backup is kept, so `undo` still brings back Jibo's original page.

## Put the original page back

Run the same file with `undo`:

```sh
sh jibo-skills-page.sh <robot ip> undo
```

On Windows, double-click `Jibo_Skills_Page.bat` and type `undo`. The backup stays on the robot in `/var/jibo/skills-page-backup`.

## If something goes wrong

| What you see | What to do |
|---|---|
| `Connection refused` or `timed out` | Check the IP address, that Jibo is on, and that SSH access is enabled. |
| `Permission denied` | The root password is wrong. |
| `REMOTE HOST IDENTIFICATION HAS CHANGED` | Normal if another robot or device had this address before. If you are sure it is your Jibo, run `ssh-keygen -R <robot ip>` and try again. |
| `not one this patch knows` | The page was already changed by something else. Nothing was changed. |
| The address shows instead of Jibo's name | The browser cannot reach port 8585 on Jibo. Everything else still works. |
| The page looks half old, half new | Reload with Ctrl+F5 (Cmd+Shift+R on a Mac). |
| Robot Status says `No data` | The browser cannot reach Jibo's body service on port 8282. The rest of the page still works. |
| Any other `STOPPED` message | It says what happened. If it says to run undo, run `undo`. |

## What it changes on the robot

In `/usr/local/bin/jibo-ssm/static/skills-service/`:

- adds `jibowork-theme.css`, `jibowork-theme.js`, `jibowork-status.js`, `jibowork-autorefresh.js` and `jibowork-console.js`
- adds five lines to `index.html` that load them

Older robots (2018 software) have a page that loads parts from outside web sites, and some of those are gone. There, the patch also adds `jibowork-page.css` and `jibowork-page.js` and replaces `index.html` with its own small page, which needs nothing from the internet. `undo` brings the old page back there too.

That folder is on a read-only partition. The installer makes it writable for the change, then read-only again.

The installer makes no other changes, apart from the backup in `/var/jibo/skills-page-backup`.

To change the patch, edit the files in `src/` and run `sh build.sh`.

This is a community project, not made or supported by Jibo Inc. Use it at your own risk.

## License

[MIT](LICENSE), copyright (c) 2026 ZetoMan666. This covers the files in this repository, not the software already on your Jibo.
