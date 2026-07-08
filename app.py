import os
import io
import datetime
from flask import Flask, request, jsonify, render_template, redirect, url_for, session, send_file
from flask_cors import CORS

from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.units import inch

from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side

# Import our Database and ML Prediction engines
from database import db
from model import run_sales_prediction

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY', 'coconut_coir_bi_secret_key')
CORS(app)

# Initialize database schema & seed values on server startup
with app.app_context():
    db.initialize_database()

# -------------------------------------------------------------------------
# Security Guard Session Check
# -------------------------------------------------------------------------
@app.before_request
def require_login():
    allowed_routes = ['login_page', 'login_api', 'static']
    if request.endpoint and request.endpoint not in allowed_routes:
        if 'user' not in session:
            return redirect(url_for('login_page'))

# -------------------------------------------------------------------------
# HTML Templates Router Paths (Routing to SPA view section)
# -------------------------------------------------------------------------
@app.route('/')
def index_page():
    if 'user' in session:
        return redirect(url_for('dashboard_page'))
    return redirect(url_for('login_page'))

@app.route('/login')
def login_page():
    if 'user' in session:
        return redirect(url_for('dashboard_page'))
    return render_template('index.html', active_route='login')

@app.route('/dashboard')
def dashboard_page():
    return render_template('index.html', active_route='dashboard')

@app.route('/products')
def products_page():
    return render_template('index.html', active_route='products')

@app.route('/sales')
def sales_page():
    return render_template('index.html', active_route='sales')

@app.route('/analysis')
def analysis_page():
    return render_template('index.html', active_route='analysis')

@app.route('/prediction')
def prediction_page():
    return render_template('index.html', active_route='prediction')

@app.route('/demand')
def demand_page():
    return render_template('index.html', active_route='demand')

@app.route('/reports')
def reports_page():
    return render_template('index.html', active_route='reports')

@app.route('/model-analytics')
def model_analytics_page():
    return render_template('index.html', active_route='model-analytics')

# -------------------------------------------------------------------------
# REST APIs: Auth
# -------------------------------------------------------------------------
@app.route('/api/login', methods=['POST'])
def login_api():
    data = request.json or {}
    username = data.get('username')
    password = data.get('password')
    role = data.get('role')
    
    if not username or not password or not role:
        return jsonify({"success": False, "message": "Missing credentials or role."}), 400
        
    user_rows = db.execute_query(
        "SELECT UserID, Username, Role FROM Users WHERE Username = %s AND Password = %s AND Role = %s",
        (username, password, role)
    )
    
    if user_rows:
        user = user_rows[0]
        session['user'] = {
            "id": user['UserID'],
            "username": user['Username'],
            "role": user['Role']
        }
        return jsonify({"success": True, "message": "Login successful.", "user": session['user']})
    return jsonify({"success": False, "message": "Invalid credentials or role."}), 401

@app.route('/api/logout', methods=['POST'])
def logout_api():
    session.pop('user', None)
    return jsonify({"success": True, "message": "Logout successful."})

@app.route('/api/user-session', methods=['GET'])
def user_session_api():
    if 'user' in session:
        return jsonify({"logged_in": True, "user": session['user']})
    return jsonify({"logged_in": False}), 401

# -------------------------------------------------------------------------
# REST APIs: Products CRUD
# -------------------------------------------------------------------------
@app.route('/api/products', methods=['GET'])
def get_products():
    search = request.args.get('search', '')
    category = request.args.get('category', '')
    
    query = "SELECT * FROM Products WHERE 1=1"
    params = []
    
    if search:
        query += " AND ProductName LIKE %s"
        params.append(f"%{search}%")
    if category:
        query += " AND Category = %s"
        params.append(category)
        
    query += " ORDER BY ProductName ASC"
    products = db.execute_query(query, tuple(params))
    return jsonify(products)

@app.route('/api/products', methods=['POST'])
def add_product():
    if session.get('user', {}).get('role') != 'Admin':
        return jsonify({"success": False, "message": "Admin clearance required."}), 403
        
    data = request.json or {}
    name = data.get('ProductName')
    category = data.get('Category')
    price = data.get('Price')
    
    if not name or not category or price is None:
        return jsonify({"success": False, "message": "Missing fields."}), 400
        
    last_id = db.execute_update(
        "INSERT INTO Products (ProductName, Category, Price) VALUES (%s, %s, %s)",
        (name, category, float(price))
    )
    return jsonify({"success": True, "message": "Product created.", "ProductID": last_id})

@app.route('/api/products/<int:pid>', methods=['PUT'])
def edit_product(pid):
    if session.get('user', {}).get('role') != 'Admin':
        return jsonify({"success": False, "message": "Admin clearance required."}), 403
        
    data = request.json or {}
    name = data.get('ProductName')
    category = data.get('Category')
    price = data.get('Price')
    
    db.execute_update(
        "UPDATE Products SET ProductName = %s, Category = %s, Price = %s WHERE ProductID = %s",
        (name, category, float(price), pid)
    )
    return jsonify({"success": True, "message": "Product details updated."})

@app.route('/api/products/<int:pid>', methods=['DELETE'])
def delete_product(pid):
    if session.get('user', {}).get('role') != 'Admin':
        return jsonify({"success": False, "message": "Admin clearance required."}), 403
        
    db.execute_update("DELETE FROM Products WHERE ProductID = %s", (pid,))
    db.execute_update("DELETE FROM Sales WHERE ProductID = %s", (pid,))
    return jsonify({"success": True, "message": "Product and matching sales purged."})

# -------------------------------------------------------------------------
# REST APIs: Sales CRUD
# -------------------------------------------------------------------------
@app.route('/api/sales', methods=['GET'])
def get_sales():
    product_id = request.args.get('product_id', '')
    start_date = request.args.get('start_date', '')
    end_date = request.args.get('end_date', '')
    
    query = """
        SELECT S.SaleID, S.Date, S.ProductID, P.ProductName, S.Quantity, S.Price, S.Revenue 
        FROM Sales S
        JOIN Products P ON S.ProductID = P.ProductID
        WHERE 1=1
    """
    params = []
    
    if product_id:
        query += " AND S.ProductID = %s"
        params.append(product_id)
    if start_date:
        query += " AND S.Date >= %s"
        params.append(start_date)
    if end_date:
        query += " AND S.Date <= %s"
        params.append(end_date)
        
    query += " ORDER BY S.Date DESC, S.SaleID DESC"
    sales = db.execute_query(query, tuple(params))
    return jsonify(sales)

@app.route('/api/sales', methods=['POST'])
def add_sale():
    data = request.json or {}
    pid = data.get('ProductID')
    date_str = data.get('Date')
    qty = data.get('Quantity')
    
    if not pid or not date_str or qty is None:
        return jsonify({"success": False, "message": "Required fields: ProductID, Date, Quantity."}), 400
        
    prod_row = db.execute_query("SELECT Price FROM Products WHERE ProductID = %s", (pid,))
    if not prod_row:
        return jsonify({"success": False, "message": "Selected product doesn't exist."}), 404
        
    price = float(prod_row[0]['Price'])
    revenue = int(qty) * price
    
    last_id = db.execute_update(
        "INSERT INTO Sales (Date, ProductID, Quantity, Price, Revenue) VALUES (%s, %s, %s, %s, %s)",
        (date_str, pid, int(qty), price, revenue)
    )
    return jsonify({"success": True, "message": "Sale transaction logged.", "SaleID": last_id})

@app.route('/api/sales/<int:sid>', methods=['PUT'])
def edit_sale(sid):
    data = request.json or {}
    pid = data.get('ProductID')
    date_str = data.get('Date')
    qty = data.get('Quantity')
    
    prod_row = db.execute_query("SELECT Price FROM Products WHERE ProductID = %s", (pid,))
    if not prod_row:
        return jsonify({"success": False, "message": "Selected product doesn't exist."}), 404
        
    price = float(prod_row[0]['Price'])
    revenue = int(qty) * price
    
    db.execute_update(
        "UPDATE Sales SET Date = %s, ProductID = %s, Quantity = %s, Price = %s, Revenue = %s WHERE SaleID = %s",
        (date_str, pid, int(qty), price, revenue, sid)
    )
    return jsonify({"success": True, "message": "Transaction record updated."})

@app.route('/api/sales/<int:sid>', methods=['DELETE'])
def delete_sale(sid):
    db.execute_update("DELETE FROM Sales WHERE SaleID = %s", (sid,))
    return jsonify({"success": True, "message": "Sales ledger transaction removed."})

# -------------------------------------------------------------------------
# REST APIs: Analytics & Chart Summaries
# -------------------------------------------------------------------------
@app.route('/api/analytics/kpi', methods=['GET'])
def get_kpis():
    qty_row = db.execute_query("SELECT SUM(Quantity) as qty FROM Sales")
    total_sales_qty = int(qty_row[0]['qty']) if qty_row and qty_row[0]['qty'] is not None else 0
    
    rev_row = db.execute_query("SELECT SUM(Revenue) as rev FROM Sales")
    total_revenue = float(rev_row[0]['rev']) if rev_row and rev_row[0]['rev'] is not None else 0.0
    
    pred_row = db.execute_query("SELECT SUM(PredictedSales) as pred FROM Predictions")
    predicted_sales = float(pred_row[0]['pred']) if pred_row and pred_row[0]['pred'] is not None else 0.0
    
    high_demand_row = db.execute_query("SELECT COUNT(*) as cnt FROM DemandForecast WHERE DemandLevel = 'High'")
    high_demand_count = high_demand_row[0]['cnt'] if high_demand_row else 0
    
    return jsonify({
        "total_sales_qty": total_sales_qty,
        "total_revenue": round(total_revenue, 2),
        "predicted_sales": round(predicted_sales, 2),
        "high_demand_count": high_demand_count
    })

@app.route('/api/analytics/charts', methods=['GET'])
def get_charts():
    if db.db_type == 'sqlite':
        monthly_query = """
            SELECT strftime('%Y-%m', Date) as MonthLabel, SUM(Quantity) as total_qty, SUM(Revenue) as total_rev
            FROM Sales 
            GROUP BY MonthLabel 
            ORDER BY MonthLabel ASC
        """
    else:
        monthly_query = """
            SELECT DATE_FORMAT(Date, '%Y-%m') as MonthLabel, SUM(Quantity) as total_qty, SUM(Revenue) as total_rev
            FROM Sales 
            GROUP BY MonthLabel 
            ORDER BY MonthLabel ASC
        """
    monthly_trends = db.execute_query(monthly_query)
    
    product_sales = db.execute_query("""
        SELECT P.ProductName, SUM(S.Quantity) as total_qty, SUM(S.Revenue) as total_rev
        FROM Sales S
        JOIN Products P ON S.ProductID = P.ProductID
        GROUP BY P.ProductName
        ORDER BY total_rev DESC
    """)
    
    category_sales = db.execute_query("""
        SELECT P.Category, SUM(S.Quantity) as total_qty, SUM(S.Revenue) as total_rev
        FROM Sales S
        JOIN Products P ON S.ProductID = P.ProductID
        GROUP BY P.Category
        ORDER BY total_rev DESC
    """)
    
    return jsonify({
        "monthly_trends": monthly_trends,
        "product_sales": product_sales,
        "category_sales": category_sales
    })

@app.route('/api/analytics/ml-metrics', methods=['GET'])
def get_ml_metrics():
    """Return average ML performance metrics from the Predictions table."""
    rows = db.execute_query(
        """SELECT AccuracyPercentage, R2Score, MAE, RMSE, MAPE 
           FROM Predictions 
           WHERE R2Score IS NOT NULL"""
    )
    if not rows:
        return jsonify({
            "accuracy": 0.0, "r2": 0.0, "mae": 0.0, "rmse": 0.0, "mape": 0.0,
            "product_count": 0, "has_data": False
        })

    def avg_col(col):
        vals = [r[col] for r in rows if r[col] is not None]
        return round(sum(vals) / len(vals), 4) if vals else 0.0

    return jsonify({
        "accuracy": avg_col("AccuracyPercentage"),
        "r2":       avg_col("R2Score"),
        "mae":      avg_col("MAE"),
        "rmse":     avg_col("RMSE"),
        "mape":     avg_col("MAPE"),
        "product_count": len(rows),
        "has_data": True
    })

# -------------------------------------------------------------------------
# REST APIs: Machine Learning Predict & Forecast
# -------------------------------------------------------------------------
@app.route('/api/predict', methods=['POST'])
def train_and_predict():
    res = run_sales_prediction()
    return jsonify(res)

@app.route('/api/predict/status', methods=['GET'])
def get_predictions_status():
    predictions = db.execute_query("SELECT * FROM Predictions ORDER BY PredictedSales DESC")
    
    if db.db_type == 'sqlite':
        hist_query = """
            SELECT P.ProductName, SUM(S.Quantity) as hist_qty
            FROM Sales S
            JOIN Products P ON S.ProductID = P.ProductID
            WHERE S.Date >= date('now', '-30 days')
            GROUP BY P.ProductName
        """
    else:
        hist_query = """
            SELECT P.ProductName, SUM(S.Quantity) as hist_qty
            FROM Sales S
            JOIN Products P ON S.ProductID = P.ProductID
            WHERE S.Date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
            GROUP BY P.ProductName
        """
    hist_sales = db.execute_query(hist_query)
    
    return jsonify({
        "predictions": predictions,
        "historical_comparison": hist_sales
    })

@app.route('/api/forecast', methods=['GET'])
def get_demand_forecast():
    forecasts = db.execute_query("SELECT * FROM DemandForecast ORDER BY ForecastQuantity DESC")
    return jsonify(forecasts)

# -------------------------------------------------------------------------
# Report Exports Core Logic
# -------------------------------------------------------------------------
def get_report_data(currency='USD'):
    sales = db.execute_query("""
        SELECT S.SaleID, S.Date, P.ProductName, P.Category, S.Quantity, S.Price, S.Revenue 
        FROM Sales S
        JOIN Products P ON S.ProductID = P.ProductID
        ORDER BY S.Date DESC
    """)
    predictions = db.execute_query("SELECT ProductName, PredictionDate, PredictedSales FROM Predictions ORDER BY PredictedSales DESC")
    forecasts = db.execute_query("SELECT ProductName, ForecastQuantity, DemandLevel FROM DemandForecast ORDER BY ForecastQuantity DESC")
    
    total_sales_qty = db.execute_query("SELECT SUM(Quantity) as qty FROM Sales")[0]['qty'] or 0
    total_revenue = db.execute_query("SELECT SUM(Revenue) as rev FROM Sales")[0]['rev'] or 0.0
    avg_sale = db.execute_query("SELECT AVG(Revenue) as avg_rev FROM Sales")[0]['avg_rev'] or 0.0
    
    top_selling = db.execute_query("""
        SELECT P.ProductName, SUM(S.Quantity) as qty
        FROM Sales S
        JOIN Products P ON S.ProductID = P.ProductID
        GROUP BY P.ProductName
        ORDER BY qty DESC LIMIT 1
    """)
    top_product = top_selling[0]['ProductName'] if top_selling else "N/A"
    
    # If currency is INR, convert currency figures using rate 83.50
    rate = 83.50 if currency == 'INR' else 1.0
    
    converted_sales = []
    for s in sales:
        s_copy = dict(s)
        s_copy['Price'] = round(float(s['Price']) * rate, 2)
        s_copy['Revenue'] = round(float(s['Revenue']) * rate, 2)
        converted_sales.append(s_copy)
        
    return {
        "sales": converted_sales,
        "predictions": predictions,
        "forecasts": forecasts,
        "kpis": {
            "total_sales_qty": int(total_sales_qty),
            "total_revenue": round(float(total_revenue) * rate, 2),
            "avg_sale": round(float(avg_sale) * rate, 2),
            "top_product": top_product
        }
    }

@app.route('/api/report/pdf', methods=['GET'])
def download_pdf_report():
    currency = request.args.get('currency', 'USD')
    data = get_report_data(currency)
    symbol = "Rs. " if currency == 'INR' else "$"
    buffer = io.BytesIO()
    
    doc = SimpleDocTemplate(buffer, pagesize=letter, rightMargin=40, leftMargin=40, topMargin=40, bottomMargin=40)
    styles = getSampleStyleSheet()
    
    primary_color = colors.HexColor("#0B3C5D")
    accent_color = colors.HexColor("#8B5A2B")
    secondary_color = colors.HexColor("#328CC1")
    neutral_dark = colors.HexColor("#1D2731")
    neutral_light = colors.HexColor("#F9F9F9")
    
    title_style = ParagraphStyle('ReportTitle', parent=styles['Heading1'], fontName='Helvetica-Bold', fontSize=22, textColor=primary_color, spaceAfter=6)
    subtitle_style = ParagraphStyle('ReportSubtitle', parent=styles['Normal'], fontName='Helvetica', fontSize=10, textColor=accent_color, spaceAfter=15)
    heading_style = ParagraphStyle('SectionHeading', parent=styles['Heading2'], fontName='Helvetica-Bold', fontSize=14, textColor=primary_color, spaceBefore=12, spaceAfter=8)
    table_header_style = ParagraphStyle('TableHeader', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=9, textColor=colors.white)
    table_cell_style = ParagraphStyle('TableCell', parent=styles['Normal'], fontName='Helvetica', fontSize=9, textColor=neutral_dark)
    
    story = []
    story.append(Paragraph("COCONUT COIR INDUSTRY", title_style))
    story.append(Paragraph(f"Sales Prediction & Demand Forecasting System Report — Generated on {datetime.date.today().strftime('%B %d, %Y')}", subtitle_style))
    story.append(Spacer(1, 10))
    
    kpis = data['kpis']
    kpi_table_data = [
        [Paragraph("<b>Total Sales Quantity:</b>", table_cell_style), Paragraph(f"{kpis['total_sales_qty']:,}", table_cell_style),
         Paragraph("<b>Total Revenue:</b>", table_cell_style), Paragraph(f"{symbol}{kpis['total_revenue']:,.2f}", table_cell_style)],
        [Paragraph("<b>Average Sale Revenue:</b>", table_cell_style), Paragraph(f"{symbol}{kpis['avg_sale']:,.2f}", table_cell_style),
         Paragraph("<b>Top Selling Product:</b>", table_cell_style), Paragraph(kpis['top_product'], table_cell_style)]
    ]
    
    kpi_table = Table(kpi_table_data, colWidths=[1.8*inch, 1.8*inch, 1.8*inch, 1.8*inch])
    kpi_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), neutral_light),
        ('PADDING', (0,0), (-1,-1), 8),
        ('BOX', (0,0), (-1,-1), 1.5, primary_color)
    ]))
    
    story.append(Paragraph("Executive Summary KPIs", heading_style))
    story.append(kpi_table)
    story.append(Spacer(1, 15))
    
    story.append(Paragraph("Machine Learning Sales Predictions & Demand Level Classification", heading_style))
    forecast_table_data = [[Paragraph("Product Name", table_header_style), Paragraph("Forecast Quantity", table_header_style), Paragraph("Demand Classification", table_header_style)]]
    
    for f in data['forecasts']:
        level = f['DemandLevel']
        if level == "High":
            lvl_html = f"<font color='{accent_color.hexval()}'><b>High</b></font>"
        elif level == "Medium":
            lvl_html = f"<font color='{secondary_color.hexval()}'><b>Medium</b></font>"
        else:
            lvl_html = "Low"
            
        forecast_table_data.append([
            Paragraph(f['ProductName'], table_cell_style),
            Paragraph(f"{f['ForecastQuantity']:,.2f}", table_cell_style),
            Paragraph(lvl_html, table_cell_style)
        ])
        
    forecast_table = Table(forecast_table_data, colWidths=[3.2*inch, 2.0*inch, 2.0*inch])
    forecast_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), primary_color),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, neutral_light]),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#E0E0E0")),
        ('PADDING', (0,0), (-1,-1), 6)
    ]))
    story.append(forecast_table)
    doc.build(story)
    
    buffer.seek(0)
    return send_file(
        io.BytesIO(buffer.getvalue()),
        mimetype='application/pdf',
        as_attachment=True,
        download_name=f'coir_sales_report_{datetime.date.today().strftime("%Y%m%d")}.pdf'
    )

@app.route('/api/report/excel', methods=['GET'])
def download_excel_report():
    currency = request.args.get('currency', 'USD')
    data = get_report_data(currency)
    wb = Workbook()
    
    navy_fill = PatternFill(start_color="0B3C5D", end_color="0B3C5D", fill_type="solid")
    zebra_fill = PatternFill(start_color="F9F9F9", end_color="F9F9F9", fill_type="solid")
    
    title_font = Font(name="Calibri", size=16, bold=True, color="0B3C5D")
    header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    bold_font = Font(name="Calibri", size=11, bold=True)
    regular_font = Font(name="Calibri", size=11)
    thin_border = Border(left=Side(style='thin', color='D0D0D0'), right=Side(style='thin', color='D0D0D0'), top=Side(style='thin', color='D0D0D0'), bottom=Side(style='thin', color='D0D0D0'))
    
    # Tab 1: Dashboard
    ws_dash = wb.active
    ws_dash.title = "Dashboard Summary"
    ws_dash['A1'] = "COCONUT COIR INDUSTRY - BUSINESS INTELLIGENCE OVERVIEW"
    ws_dash['A1'].font = title_font
    
    ws_dash['A4'] = "KPI Metric"
    ws_dash['B4'] = "Value"
    ws_dash['A4'].font = header_font
    ws_dash['A4'].fill = navy_fill
    ws_dash['B4'].font = header_font
    ws_dash['B4'].fill = navy_fill
    
    kpis = data['kpis']
    kpi_rows = [
        ("Total Sales Quantity", kpis['total_sales_qty']),
        ("Total Revenue", kpis['total_revenue']),
        ("Average Transaction Value", kpis['avg_sale']),
        ("Top Performer Product", kpis['top_product'])
    ]
    
    currency_fmt = '"Rs. "#,##0.00' if currency == 'INR' else '$#,##0.00'
    
    for idx, (k, v) in enumerate(kpi_rows, start=5):
        ws_dash.cell(row=idx, column=1, value=k).font = bold_font
        cell = ws_dash.cell(row=idx, column=2, value=v)
        cell.font = regular_font
        if isinstance(v, float):
            cell.number_format = currency_fmt
        elif isinstance(v, int):
            cell.number_format = '#,##0'
        ws_dash.cell(row=idx, column=1).border = thin_border
        cell.border = thin_border
        
    ws_dash.column_dimensions['A'].width = 28
    ws_dash.column_dimensions['B'].width = 24
    
    # Tab 2: Forecast
    ws_fore = wb.create_sheet(title="Predictions")
    ws_fore['A1'] = "Sales Predictions & Demand Level Classification"
    ws_fore['A1'].font = title_font
    
    headers = ["Product Name", "Forecast Quantity", "Demand Level"]
    for col_idx, h in enumerate(headers, start=1):
        cell = ws_fore.cell(row=3, column=col_idx, value=h)
        cell.font = header_font
        cell.fill = navy_fill
        
    for r_idx, f in enumerate(data['forecasts'], start=4):
        ws_fore.cell(row=r_idx, column=1, value=f['ProductName']).font = regular_font
        
        qty_cell = ws_fore.cell(row=r_idx, column=2, value=f['ForecastQuantity'])
        qty_cell.font = regular_font
        qty_cell.number_format = '#,##0.00'
        
        lvl_cell = ws_fore.cell(row=r_idx, column=3, value=f['DemandLevel'])
        lvl_cell.font = bold_font
        
        for c in range(1, 4):
            cell = ws_fore.cell(row=r_idx, column=c)
            cell.border = thin_border
            if r_idx % 2 == 1:
                cell.fill = zebra_fill
                
    ws_fore.column_dimensions['A'].width = 28
    ws_fore.column_dimensions['B'].width = 22
    ws_fore.column_dimensions['C'].width = 18
    
    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    
    return send_file(
        io.BytesIO(buffer.getvalue()),
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        as_attachment=True,
        download_name=f'coir_sales_report_{datetime.date.today().strftime("%Y%m%d")}.xlsx'
    )

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=True)
