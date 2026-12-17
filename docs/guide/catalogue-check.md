# Checking the catalogue

This page lists the checks for the day the catalogue opens. MCSuperMods' tests check Get more, templates and the catalogue's own tools against a copy of the catalogue made on the test machine, signed with a key made for the test. What only the real catalogue can show is whether the community repository on GitHub, its checks and its signature work for real readers. Each step says what to do and what you should see. If you see something else, note the step number and what was on the screen (a screenshot helps) and tell the developer.

Until the catalogue opens, Get more says "The catalogue is not open yet" and reads nothing; these checks wait. See [Templates](templates.md) and [Plugins](plugins.md) for how it works.

## How the catalogue opens

The owner opens it once. The owner of the community repository does it with the main session's help; seen from the app, the five steps are:

1. **The public key is checked.** The owner makes the catalogue's key pair on their own computer and keeps the private key as the community repository's secret. The main session checks the public key the owner gives it (44 characters) and that it is none of the keys used in tests.
2. **The community repository gets its files.** The catalogue's folders for plugins and templates, with the public key, go to the community repository, whose settings let its checks push and open pull requests and require **Plugin check** and **Template check** on every pull request.
3. **Both lists are signed.** **Plugin index** and **Template index** run once on GitHub and sign the two lists.
4. **Both signatures are checked.** The main session reads the two lists and their signatures straight from the repository and checks them against the public key there.
5. **The app ships the key.** Only then does a release of MCSuperMods carry the public key. From that release on, Get more reads the catalogue.

You need that release on Windows, a mod open, and a GitHub account for steps 6 and 7.

## 1. Get more is open

1. Open **Settings → Plugins**.

You should see **Get more** with "Plugins and templates from MCSuperMods' catalogue, checked before they are listed." Before the release with the key it is not there.

2. Press **Get more**.

You should see two tabs, **Plugins** and **Templates**, and no "The catalogue is not open yet". With nothing listed yet, the Templates tab says "The catalogue has no templates yet."

## 2. Search and the palette

1. Press Ctrl+K and type "get templates".

You should see **Get more templates…**. Choose it: Settings opens at Get more's **Templates**.

2. Once a template is listed, type its name.

You should see "Get: <name>, a template". Choose it: Get more opens at that template's page.

## 3. A template's card and See it

Once a template is listed:

1. On the **Templates** tab, look at its card.

You should see its picture, title, sentence, **What it adds**, **Works on**, **Needs**, who made it and when, and the licence in words.

2. Open it and press **See it**.

You should see "Getting the template…", then what it adds drawn with each thing's live view, within about two seconds. Nothing is added to your mod.

## 4. Add to my mod

1. Press **Add to my mod** on the same page. Type a name and press **Add**.

You should see "Added <title>: <n> things." and its first thing open. **Undo** takes all of it back in one step.

2. For a CC BY 4.0 template, open **Pack settings → Credit**.

You should see its maker.

## 5. The AI helper

Set your AI key first. Then ask the helper "is there a template for <something a listed template makes>?".

You should see the helper name the template and point to **See it** in Get more's **Templates**. It adds nothing.

## 6. Share a template

1. Make a small block with your own picture. Choose **Save as a template…** on it from the element list's menu. Tick **The pictures and sounds are my own, not Minecraft's** and press **Save**.

You should see "<title> 1.0.0 is in My templates."

2. In **Settings → Templates**, press **Share it…** on it.

You should see the form **Share a template** open in your browser with the title, sentence and licence filled in, and in MCSuperMods: "Drag the file MCSuperMods just saved into the form and press Submit."

3. Drag the `.zip` into the form and press Submit.

Within a few minutes you should see a comment on the issue with the check's answer in plain words. A first template from a new maker waits for a maintainer: a pull request labelled `needs-maintainer`.

## 7. Listed, then updated

1. Wait for the maintainer to merge it. A few minutes later, open Get more's **Templates** again.

You should see your template listed. If you open Get more while GitHub is still changing the list, you may see "The catalogue is being updated; try again in a few minutes." with the last list; it goes away by itself.

2. Save the template again (version 1.0.1) and share it as in step 6.

Once it is listed, you should see **Update ready** on its card, and what changed on its page.

## 8. A recall

Only the owner can recall a version. It is done in the community repository's `templates/recalled.json`. After one is recalled and the list signed again:

You should see the version turned off with "Turned off by MCSuperMods:" and the reason, and Settings → Templates saying "The catalogue turned this version off." for your copy.

## 9. Plugins too

1. Open a listed plugin's page. It is on the **Plugins** tab; press **Add it**.

You should see the question **Add <plugin>?** with **What it adds** and **What it may do**, and no "Not checked by MCSuperMods" line.
