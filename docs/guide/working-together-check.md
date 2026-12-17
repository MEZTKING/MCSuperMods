# Checking working together

Working together is checked by MCSuperMods' tests with two copies of the app on one computer, linked through the codes with no address check and no relay: the invite and the answer, the same three words on both, a change each way, two people on one field, a text one person writes, undo, a guest's picture reaching the host's folder, saving, **Can only look**, **Keep a copy…** and **Stop sharing**. No test ever talks to an address check, a relay or any other computer. What only you can check is two computers in two homes over the internet, and a relay when they cannot reach each other. This page walks you through it. Each step says what to do and what you should see. If you see something else, note the step number and what was on the screen (a screenshot helps) and tell the developer.

You need two computers with the same MCSuperMods version, a friend at the other one (or a second computer on another network, such as a phone's hotspot), a way to send each other text (a chat is best), and a small mod on the host's computer. Read [Working together](working-together.md) first if you have not.

## 1. Your names and finding each other

1. On both computers: **Settings**, **Working together**. Type **Your name for others** (for example "Ann" on the host and "Ben" on the guest).
2. Under **Finding each other**, keep **A free address check**.

You should see "A free address check run by Cloudflare tells each computer its public address and port; it sees nothing of your mod." under it.

## 2. Sharing the mod

1. On the host: open the mod, **File**, **Work together…**, **Invite someone**.
2. Press **Copy** and send the invite code to the guest in your chat.

You should see the code, a line of a few hundred letters and digits, with "Send this code to your friend however you already talk. It works once and for 30 minutes."

## 3. Joining

1. On the guest: **File**, **Join a mod…**. **Paste the invite code**, press **Make my answer code**.
2. Press **Copy** and send the answer code back.
3. On the host: paste it into **Their answer code** and press **Connect**.

You should see "Connecting…" on the host for a few seconds, then "Ben wants to join with these words:" and three words. The guest sees "Check that Ann sees these words too, then wait to be let in:" and the same three words. Write down how long "Connecting…" took. If you see "Could not reach Ben. Try the same network, a VPN you both use, or a relay of your own.", go to step 8.

## 4. Let them in

1. Read the words to each other. They must be the same.
2. On the host: keep **Can change things** and press **Let them in**.

You should see "Bringing Ann's mod to this computer…" on the guest, then the mod as the host has it. The status bars say "Working together with Ben" and "Working together with Ann". Each **Who is here** list shows the other person.

## 5. Changes each way

1. On the host: open a block and change its name. On the guest: open another thing and change a number.
2. Both open the same block. The guest draws a picture for it (**Draw**) and keeps it.
3. Both type into the same field at the same moment.

You should see each change on the other computer within a second, and each other's coloured initial beside what the other has open. The picture appears on the host. In step 3, one of you sees "… changed this at the same moment; your change was not kept" with **Put mine back**. Write down roughly how long a change took to arrive.

## 6. Saving

1. On the guest: **Save** (Ctrl+S).
2. On the host: wait a minute after the last change, then open **History…**.

You should see "Saved on Ann's computer at …" with the time on the guest. On the host, the mod is saved without pressing Save, and the newest history point names Ben for his changes.

## 7. Dropping and coming back

1. On the guest: turn off the network for about ten seconds, then turn it back on.

You should see "The link to Ann dropped. It is being tried again." on the guest and the link back by itself within a few seconds of the network returning, without new codes. Changes the guest made while it was down arrive on the host. Write down how long the network was off and whether the link came back.

## 8. A relay, if the computers could not reach each other

Only if step 3 said "Could not reach …", or to try a relay anyway. You need a TURN relay (your own, for example coturn on a home server or a cloud machine, or one a friend or a service gives you) with its address, user name and password.

1. On both computers: **Settings**, **Working together**, **A relay of your own**. Type the **Address**, **User name** and **Password**, press **Save relay**.
2. Do steps 2 to 4 again with new codes.
3. Then tick **Only through my relay** on one computer and do steps 2 to 4 once more.

You should see "Relay saved: …" and "Password saved", and the password box empty again. The link opens through the relay: steps 4 and 5 work as before, perhaps a little slower. If you see "Your relay did not answer within 20 seconds. Check its address, user name and password.", check them and write down which relay you used.

## 9. The end

1. On the host: **Stop sharing**.
2. On the guest: **Keep a copy…**, choose a folder.

You should see "Ann has stopped sharing" on the guest. Keep a copy makes a new mod in the folder you chose, open as the guest's own, with the host in Pack settings' **Credit**. The status bars no longer say "Working together".

## What to send the developer

For each step: what you saw, and anything different from this page. With it: whether the two computers were on the same network, home networks, an office, a school or a mobile connection; whether the address check was on or **None**; whether a relay was needed; and the times you wrote down in steps 3, 5 and 7.
