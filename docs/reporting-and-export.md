# Reports and export

Open [Reports](http://localhost:5173/admin/reports). Select an executive, customer, purchase, product, branch, funnel, recommendation, feedback, notification or certificate report. CSV downloads apply the selected scope and contain a generated timestamp, reporting period, filters, sample metrics, and a demonstration designation. Exports default to aggregates and use UTF-8 with a BOM. Strings with spreadsheet formula prefixes are escaped before CSV quoting. Cell quotes and line endings are handled independently of spreadsheet formula protection.

Print report uses the browser's print action and a print layout containing the full report table. The user's printer or save-to-PDF destination is selected in the browser. Results display the reporting timezone and filters. Transaction amounts are recorded ILS, with CSV value metrics explicitly labeled as minor units. Notification rows show unavailable when the required source records are missing.
