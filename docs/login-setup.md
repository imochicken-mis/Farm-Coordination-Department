# Login setup (users kept in the Google Sheet)

How it works

1. Users are rows in a **Users** tab of the Google Sheet (username, name, role, allowed tabs, active, salt, password hash).
2. The website shows a sign in screen. It sends the username and password to the **Apps Script**.
3. The Apps Script checks them against the Users tab. If correct it returns a **session token** (valid 6 hours).
4. The website adds the token to every request. The Apps Script **refuses every read and save without a valid token**
   (the sign in screen alone would not protect the data, because the Web App link is public).
5. A user only sees, and can only save in, the tabs listed for them.

Passwords are never stored as text. Only a salted SHA-256 hash is kept (columns F and G of the Users tab).

## One time setup

Do this in order. The app keeps working as before until step 6, so nobody is locked out.

1. Open the Google Sheet > **Extensions > Apps Script**. Paste the whole of `apps-script/google-sheet-script.gs`
   (it replaces the old code) and **Save**. Close the Apps Script tab and **reload the Google Sheet**:
   a new menu **Farm App** appears at the top.
2. **Farm App > Create Users tab.** A **Users** tab is created with one row: `admin`.
3. **Farm App > Set user password**, type `admin`, then a password (at least 6 characters).
   Do the same for every user you add (see "Add a user").
4. Apps Script > **Deploy > Manage deployments > pencil > Version: New version > Deploy**.
   The link does not change.
5. Test the sign in without risk first: in `js/config.js` set `AUTH.enabled = true` and open the site.
   The sign in screen should appear. (Data will still load, because the Apps Script is not strict yet.)
6. When sign in works, make it strict:
   - Apps Script: change `const AUTH_REQUIRED = false;` to `true`, then **Deploy > Manage deployments > New version**.
   - Keep `AUTH.enabled = true` in `js/config.js`.

To go back to no login: set `AUTH_REQUIRED = false` (new version) and `AUTH.enabled = false`.

## Admin tab (manage users in the website)

After the sign in is on, administrators see an **Admin** tab in the sidebar. Other users never see it, and the
Apps Script refuses its requests from anybody who is not an administrator.

- **Users:** list of all users. **+ Add User** (username, name, role, tabs, password) and **Edit** (name, role,
  tabs, active, new password). Leave the password empty on Edit to keep the current one.
- **Sign In Log:** the last 100 sign in attempts (success or failed), newest first.
- A change ends the current session of that user, so the new rights apply at the next sign in.
- You cannot deactivate or demote your own account, and at least one active administrator must always remain.
- Users are not deleted. Set them inactive (the row stays in the Users tab for the record).

The Admin tab replaces the old placeholder "Settings" tab. After you add a new tab to the sidebar, it appears in the
Tabs list of the user dialog by itself.

If you update the Apps Script from an older version, paste the whole new file again and deploy a **new version**
(the Admin tab needs the new admin functions).

## Users tab columns

| Column | Meaning |
|---|---|
| A Username | Lower case, no spaces. Not case sensitive when signing in. |
| B Name | Shown at the top of the page. |
| C Role | `admin` (sees every tab) or `input` (data entry). |
| D Tabs | `*` for all, or the pages the user may use, separated by commas: `feed-order-sheet, purchase-orders, grn` |
| E Active | `TRUE` or `FALSE`. FALSE stops the user from signing in. |
| F Salt, G Password Hash | Filled by the menu. Never type them. |

## Add a user

1. Add a row in the Users tab: username, name, role, tabs, active = TRUE.
2. **Farm App > Set user password** for that username.

## Reset a password

**Farm App > Set user password** again for the same username.

## Stop a user

Set Active to `FALSE`. A user who is signed in loses access when the session ends (6 hours at most).
To stop at once, keep Active FALSE and wait, or deploy a new version (this clears all sessions).

## Protection that is built in

- Wrong password 5 times: that username is locked for 10 minutes.
- Unknown username and wrong password give the same message and take the same time.
- Every sign in (success or failed) is written to the **Login Log** tab.
- Tabs a user may not use are hidden, and the Apps Script refuses saves into them.
- The password is sent only over https (the Apps Script link is https) and is never saved in the browser.

## Things to know

- Share the Google Sheet only with administrators. Anyone who can open the Users tab can see the hashes,
  and anyone who can edit it can change roles.
- The session is kept by Google's cache. In rare cases Google drops it earlier and the user must sign in again.
- Host the website on **https** (not plain http) when it goes online.
- Not done yet (next steps): saving the username on each saved row ("Saved By"), and the admin part
  (user management page, reports).

## If something does not work

| Message | What to check |
|---|---|
| Could not reach the server | `SHEET_URLS.feedOrder` link is correct, the new version is deployed, and the Web App access is "Anyone". |
| Incorrect username or password | Password set with the menu? Active = TRUE? |
| The sign in screen comes again and again | `AUTH_REQUIRED` is true but the new version was not deployed, or the session time is over. |
| You do not have permission to save here | The user's Tabs column does not include that page. |
