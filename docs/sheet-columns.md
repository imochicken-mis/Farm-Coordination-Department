# Sheet tabs and their columns

The Apps Script finds the columns of a tab by the **header text in row 1**. The order of the columns does not
matter, and a column can be inserted anywhere (for example "Hatch No"). The header is compared without spaces,
capital letters or signs: `Buy Back` = `Buyback`, `FOC(4%)` = `foc4`.

A header the script does not know is simply left alone (the script never writes into it).
If a column has no matching header, the script uses the place of that column in the list below, when that
place is free. After you change a sheet, use the menu **Farm App > Check the sheet tabs**: it shows for every
tab which columns were found by header, and which are missing.

| Tab | Headers (row 1) |
|---|---|
| Feed Order Sheet | Order No, Expected Delivery Date, Farm Name, Item Code, Item Name, Bag Qty, Tonnage, Remarks |
| Feed PO | Po No, Po Date, Order No, Suppliers, Item Code, Item Name, Bag Qty, Unit Price, Amount, Expected Delivery Date, Farm Name |
| Feed GRN | GRN No, GRN Date, Order No, Expected Delivery Date, Farm Name, PO No, PO Date, Item Code, Item Name, **Bag Qty**, Tonnage, Value, Cheque No, Invoice No |
| C.Dist.Forecast | Hatch Date, **Hatch No**, Pannala, Kotadeniyawa, Epaladeniya, Weerapokuna, Buyback, Sale, Total |
| C.Dist.Actual | Hatch No, Hatch Date, Chicks Code, Quantity, Pannala, Kotadeniyawa, Weerapokuna, Epaladeniya, Buy Back, Sale, Culls Chicks Sale, Total Sale |
| C.Parent.For | Year, Date, Quantity, FOC(4%), Total, FOC(14%) |
| C.Parent.Act | Year, Date, Quantity, FOC(4%), Total, FOC(14%) |
| Master Items | Item Code, Item Name (new items are added by "Items Add" on the Feed Order Sheet page) |
| KPIMONTH | Department Name, Month, KPI No, KPI Name, Value, Standard, **Status** (`Active` or `Inactive`; blank = Active), Days (data), Computed At. One row per KPI and month, e.g. `September 2026` (KPI 03: the year in Month). Filled by the menu **Farm App > Refresh KPIMONTH (this month)** (or daily with **Refresh KPIMONTH every day**): it updates only the rows of the current month, a new month adds new rows at the bottom, earlier months stay as they are. Status is never changed by a refresh. The on / off switch on each KPI Overview card shows the Status and writes it when clicked (the card itself does not change). An old Month / KPIName / KPIValue / Active tab is moved to the new layout on the first refresh. |
| Users, Login Log | made by the menu Farm App > Create Users tab |

Notes
- Actual Parents (website tab): read-only, shows the rows of the **C.Parent.Act** tab, with a From / To filter on the Date. It has no tab of its own in the sheet.
- Forecast Parents (website tab): read-only, shows the rows of the **C.Parent.For** tab, with a From / To filter on the Date. It has no tab of its own in the sheet.
- Chicks Distri. Report (website tab): read-only, shows the rows of the **C.Dist.Actual** tab in the layout of the printed hatchery sheet.
- Input Plan (website tab): read-only, shows the rows of the **C.Dist.Forecast** tab, with a From / To filter on the Hatch Date. It has no tab of its own in the sheet.
- Feed Order Sheet report (website tab "weekly-order"): read-only, shows the rows of the **Feed Order Sheet** tab, with a From / To date filter. It has no tab of its own in the sheet.
- Feed Actual Distri. (website tab): read-only, shows the rows of the **Feed GRN** tab. It has no tab of its own in the sheet.
- C.Dist.Forecast: one row per **Hatch No**. Saving the same Hatch No again adds the new cages to that row.
- C.Dist.Actual: one row per line. Hatch No and Hatch Date are repeated on every line.
- C.Parent.Act: saving a year again replaces the rows of that year.
- After you change the Apps Script code: Deploy > Manage deployments > pencil > Version: New version > Deploy.
