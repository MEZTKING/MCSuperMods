# Checking Publish to Modrinth

Publishing to Modrinth is checked by MCSuperMods' tests against a stand-in for Modrinth on the test computer, with a made-up token: the token card, a new project with two ways and two pictures, the list of what will be sent compared request by request with what the stand-in received, a second version, and a token without a scope. No test ever talks to Modrinth itself. What only you can check is your first real publish with your own account, and how the project looks on Modrinth. This page walks you through it. Each step says what to do and what you should see. If you see something else, note the step number and what was on the screen (a screenshot helps) and tell the developer.

You need a Modrinth account, a mod you are happy to publish (a small one is best for a first try; the project stays a draft that only you can see until you submit it), and an internet connection. Read [Publish to Modrinth](publish-to-modrinth.md) first if you have not.

## 1. Your token

1. **Settings**, **Modrinth**. Press **Open Modrinth’s token page**, sign in, and make a personal access token named "MCSuperMods" with the six scopes the card lists ticked.
2. Copy the token, paste it into the card and press **Save and check**.

You should see "The token works: it is <your Modrinth name>’s." and "Token saved (…abcd), <your name>’s" with the last four characters of your token. The box is empty again; the whole token is shown nowhere.

## 2. Nothing sent before you press

1. Open your mod. **File**, **Export**, **Publish to Modrinth…**
2. Go through the steps without pressing **Check the name**, **Choose categories** or **Publish**.

You should see "Publishing with your token (ending …abcd)." at the top. On Modrinth, your projects list (**Dashboard**, **Projects**) shows nothing new.

## 3. A new project

1. **Where**: **A new project on Modrinth**.
2. **What**: keep **Fabric mod** ticked; tick **Data pack** too when it is offered.
3. **Page**: check the title, press **Check the name** (you should see "This address is free."), write a summary, press **Fill it in for me** under the description and read the draft beside it in **As Modrinth shows it**. Press **Choose categories** and keep or change the suggestion; choose a licence.
4. **Pictures**: take a picture in Try it first if you have none (F6, **Take a picture**). Choose an icon and two gallery pictures, and give the first a title.
5. **Version**: keep the number, press **Fill it in for me** under **What changed** and read the draft.
6. **Check**: answer the AI question.

You should see "Nothing stops this publish." and, under **Good to know**, that players need Fabric API and that a new project starts as a draft. Write down any sentence under **Fix these before publishing** you did not expect.

## 4. What will be sent, then Publish

1. **What will be sent**. Read the list: the project, one upload a way you ticked, and one picture each. Press **Save this list** and keep the file.
2. Press **Publish**.

You should see each request said in words as it goes, then **Published** with the project, each version and "2 pictures in the gallery", **Open on Modrinth**, and "Look at your project’s page, then press Submit for review on Modrinth."

## 5. On Modrinth

Press **Open on Modrinth** and look at the project's page in your browser (do not submit it yet).

You should see:

- The title, the summary, the icon and the description as **As Modrinth shows it** drew them (tables, pictures and spacing may differ a little).
- The project marked as a draft, with your categories and licence.
- **Versions**: one version a way, each with the number you chose, your changelog, the Minecraft version, and the right loader (**Fabric** for the mod, **Data Pack** for the data pack). The Fabric mod lists **Fabric API** as a required dependency. A data pack version has its resource pack as a second file.
- **Gallery**: your pictures, the first one featured, with its title.

Download the Fabric mod's file from the page and play it in Minecraft with Fabric API: it should be your mod, and its version (in Mod Menu or the game's log) should be the number you published. Note anything that differs from the list you saved in step 4.

## 6. A second version

1. Change something small in your mod and save it.
2. **Publish to Modrinth…** again. **Where** offers **A new version of my project <name>**: press **Find my project**.
3. **Version** suggests the next number ("Last published: 1.0.0."); write what changed, answer the AI question, and **Publish**.

You should see "Found <name> on Modrinth. It has <n> versions." on **Where**, and on Modrinth the new version beside the old one, while the page, icon and gallery stay as they were.

## 7. When Modrinth says no

1. On Modrinth, make a second token without **Create versions**. Save it in **Settings**, **Modrinth** with **Save and check**.
2. Publish a new version as in step 6.

You should see on **Published**: "Modrinth did not take everything: Modrinth did not accept your token for this. Make a token on Modrinth that can create versions, then save it in Settings > Modrinth." and "Nothing reached Modrinth." Save your full token again afterwards, and delete the second token on Modrinth.

## Afterwards

When you are happy with the page, press **Submit for review** on Modrinth yourself; MCSuperMods never does. If you made the project only to try this, you can delete it on Modrinth. **Forget my token** in **Settings**, **Modrinth** removes the token from this computer; delete it on Modrinth too when you no longer need it.
