import datetime
import math
import numpy as np
from sklearn.linear_model import LinearRegression
from sklearn.metrics import r2_score, mean_absolute_error, mean_squared_error, mean_absolute_percentage_error
from database import db

def fit_linear_regression(x, y):
    """
    Fits a simple linear regression y = m * x + c using Ordinary Least Squares.
    Returns (slope, intercept). If len(x) < 2, returns (0, y[0]) or (0, 0).
    """
    n = len(x)
    if n < 1:
        return 0.0, 0.0
    if n == 1:
        return 0.0, float(y[0])
        
    mean_x = sum(x) / n
    mean_y = sum(y) / n
    
    num = 0.0
    den = 0.0
    for xi, yi in zip(x, y):
        num += (xi - mean_x) * (yi - mean_y)
        den += (xi - mean_x) ** 2
        
    if den == 0.0:
        return 0.0, mean_y
        
    slope = num / den
    intercept = mean_y - slope * mean_x
    return slope, intercept

def run_sales_prediction():
    """
    Trains a Linear Regression model for each product using historical monthly sales.
    Predicts sales for the next month, classifies the demand level, and writes
    the results to the Predictions and DemandForecast tables.
    """
    # 1. Fetch sales data joined with products
    query = """
        SELECT S.Date, P.ProductName, S.Quantity, S.Revenue 
        FROM Sales S
        JOIN Products P ON S.ProductID = P.ProductID
    """
    sales_data = db.execute_query(query)
    
    if not sales_data:
        return {"success": False, "message": "No historical sales data found to train model."}
        
    # Group by product, year, month and sum quantity
    monthly_groups = {}
    for row in sales_data:
        prod_name = row['ProductName']
        date_val = row['Date']
        
        # Parse date_val
        if isinstance(date_val, str):
            try:
                dt = datetime.datetime.strptime(date_val[:10], "%Y-%m-%d")
            except Exception:
                continue
        elif isinstance(date_val, datetime.date) or isinstance(date_val, datetime.datetime):
            dt = date_val
        else:
            continue
            
        year = dt.year
        month = dt.month
        qty = int(row['Quantity'])
        
        key = (prod_name, year, month)
        monthly_groups[key] = monthly_groups.get(key, 0) + qty
        
    # Format into chronological lists per product
    products_data = {}
    for (prod_name, year, month), qty in monthly_groups.items():
        if prod_name not in products_data:
            products_data[prod_name] = []
        products_data[prod_name].append((year, month, qty))
        
    # Clear predictions
    db.execute_update("DELETE FROM Predictions")
    db.execute_update("DELETE FROM DemandForecast")
    
    prediction_results = []
    today = datetime.date.today()
    if today.month == 12:
        next_month_date = datetime.date(today.year + 1, 1, 1)
    else:
        next_month_date = datetime.date(today.year, today.month + 1, 1)
    next_month_str = next_month_date.strftime("%Y-%m-%d")
    
    all_metrics = []
    for prod_name, records in products_data.items():
        # Sort chronologically by year and month
        records.sort(key=lambda r: (r[0], r[1]))
        
        # Create X (Time index: 1, 2, 3...) and y (Quantity)
        x_vals = list(range(1, len(records) + 1))
        y_vals = [r[2] for r in records]
        
        if len(x_vals) >= 2:
            X = np.array(x_vals).reshape(-1, 1)
            y = np.array(y_vals)
            
            model = LinearRegression()
            model.fit(X, y)
            
            # Predict in-sample to calculate metrics
            y_pred = model.predict(X)
            
            r2 = float(r2_score(y, y_pred))
            mae = float(mean_absolute_error(y, y_pred))
            rmse = float(math.sqrt(mean_squared_error(y, y_pred)))
            
            try:
                mape = float(mean_absolute_percentage_error(y, y_pred)) * 100.0
            except Exception:
                mape = 0.0
                
            accuracy = r2 * 100.0
            
            # Predict next step
            next_x = np.array([[len(x_vals) + 1]])
            predicted_val = float(model.predict(next_x)[0])
        else:
            r2, mae, rmse, mape, accuracy = 0.0, 0.0, 0.0, 0.0, 0.0
            predicted_val = float(y_vals[0]) if len(y_vals) == 1 else 0.0
            
        # Prevent negative values
        predicted_val = max(0.0, predicted_val)
        predicted_val = round(predicted_val, 2)
        
        metrics = {
            "accuracy": round(accuracy, 2),
            "r2": round(r2, 4),
            "mae": round(mae, 2),
            "rmse": round(rmse, 2),
            "mape": round(mape, 2)
        }
        all_metrics.append(metrics)
        
        # Save to database
        db.execute_update(
            """INSERT INTO Predictions 
               (ProductName, PredictionDate, PredictedSales, AccuracyPercentage, R2Score, MAE, RMSE, MAPE) 
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
            (prod_name, next_month_str, predicted_val,
             metrics["accuracy"], metrics["r2"], metrics["mae"], metrics["rmse"], metrics["mape"])
        )
        
        # Classify demand
        if predicted_val > 2000:
            demand_level = "High"
        elif predicted_val >= 1000:
            demand_level = "Medium"
        else:
            demand_level = "Low"
            
        db.execute_update(
            "INSERT INTO DemandForecast (ProductName, ForecastQuantity, DemandLevel) VALUES (%s, %s, %s)",
            (prod_name, predicted_val, demand_level)
        )
        
        prediction_results.append({
            "product_name": prod_name,
            "prediction_date": next_month_str,
            "predicted_sales": predicted_val,
            "demand_level": demand_level,
            "metrics": metrics
        })
        
    def avg(key):
        vals = [m[key] for m in all_metrics if m[key] is not None]
        return round(sum(vals) / len(vals), 4) if vals else 0.0

    aggregate_metrics = {
        "accuracy": avg("accuracy"),
        "r2":       avg("r2"),
        "mae":      avg("mae"),
        "rmse":     avg("rmse"),
        "mape":     avg("mape"),
    }
        
    return {
        "success": True, 
        "message": f"Predictions completed successfully for {len(prediction_results)} products (Scikit-Learn Regression Engine).",
        "results": prediction_results,
        "aggregate_metrics": aggregate_metrics
    }
