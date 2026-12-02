/* Central place for all Google Sheet links.
   Paste the Apps Script "Web app" URL for each tab here
   (it looks like https://script.google.com/macros/s/XXXX/exec).
   Leave '' = entries are saved in this browser only. */
const SHEET_URLS = {
  feedOrder: 'https://script.google.com/macros/s/AKfycbyqIMzF4u0YIzal24sKKxA0FJ6PpcregyF48RQufYJofcJgp4buhTOz5-a396JtOhb_Rw/exec',  // Feed Order Sheet
  feedPO: 'https://script.google.com/macros/s/AKfycbyqIMzF4u0YIzal24sKKxA0FJ6PpcregyF48RQufYJofcJgp4buhTOz5-a396JtOhb_Rw/exec',  // Purchase Orders ("Feed PO" tab). Same Google Sheet file, so the same link.
  feedGRN: 'https://script.google.com/macros/s/AKfycbyqIMzF4u0YIzal24sKKxA0FJ6PpcregyF48RQufYJofcJgp4buhTOz5-a396JtOhb_Rw/exec'      // GRN ("Feed GRN" tab). Same Google Sheet file, so the same link.
};

/* Sign in.
   enabled: false = the app opens without a login (as before).
   Turn it on (true) only AFTER: the Users tab and passwords are ready, AUTH_REQUIRED = true in the
   Apps Script and a new version is deployed. Steps: docs/login-setup.md */
const AUTH = {
  enabled: true,
  urlKey: 'feedOrder'   // which link of SHEET_URLS is used to sign in
};
