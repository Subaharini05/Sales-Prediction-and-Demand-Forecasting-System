# Coconut Coir Sales Prediction & Demand Forecasting System

A streamlined Business Intelligence (BI) and sales prediction web application built for the Coconut Coir Industry. The application uses historical sales logs to perform linear regression forecasting, classifies future demand, and generates report formats for executive analysis.

## Features

- **User Login & Session Control:** Role-based access with Admin and Standard User views.
- **Interactive Dashboard:** Core business metrics (sales totals, revenues, predictions) and interactive charts.
- **Product Management:** Complete database management for coir catalog items (Admin role).
- **Sales Ledger:** Live transaction logs containing dates, items, quantities, and pricing.
- **Business Intelligence Analytics:** In-depth charts outlining monthly sales trends and product categories.
- **Scikit-Learn Regression Engine:** Chronological time-series prediction fitting Ordinary Least Squares (OLS) models.
- **Demand Classification:** Automatic thresholds labeling predicted volumes as High, Medium, or Low Demand.
- **Metric Verification:** Model scoring containing accuracy, R² score, MAE, RMSE, and MAPE values.
- **BI Report Center:** Export print-ready PDF reports (ReportLab) or spreadsheet Excel ledgers (openpyxl) with USD/INR currency conversions.

## Architecture

This project is built using a clean, simplified single-page application (SPA) directory layout:

```
Project/
│
├── app.py              # Main Flask server entry and API endpoints
├── model.py            # Scikit-Learn linear regression forecasting model logic
├── database.py         # Connection manager with SQLite/MySQL fallback and seeding
├── requirements.txt    # Project dependencies
├── README.md           # Documentation
├── dataset/            # Optional location for raw dataset files
├── templates/
│   └── index.html      # Unified single-page template containing all views
├── static/
│   ├── css/
│   │   └── style.css   # Main stylesheet
│   ├── js/
│   │   └── script.js   # Client-side router, AJAX controllers, and Chart.js logic
│   └── images/         # Asset images directory
└── reports/            # Target directory for generated reports
```

## Setup & Running

1. **Install Dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

2. **Run Server:**
   ```bash
   python app.py
   ```
   Or double-click `start_app.bat` on Windows.

3. **Open App:**
   Navigate to [http://localhost:5000](http://localhost:5000) in your browser.

## Credentials

- **Admin Account:** `admin` / `admin123`
- **Standard User Account:** `user` / `user123`
