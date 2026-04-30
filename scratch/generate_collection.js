const fs = require('fs');
const path = require('path');

const modules = {
  "Auth": [
    { name: "Login", method: "POST", path: "/auth/login", body: { mobile: "9876543210", password: "password123" } },
    { name: "Refresh Token", method: "POST", path: "/auth/refresh", body: { refreshToken: "refresh-token-here" } },
    { name: "Logout", method: "POST", path: "/auth/logout", body: { refreshToken: "refresh-token-here" } },
    { name: "Request OTP", method: "POST", path: "/auth/request-otp", body: { mobile: "9876543210" } }
  ],
  "Users": [
    { name: "Get Me", method: "GET", path: "/users/me" },
    { name: "Update Me", method: "PATCH", path: "/users/me", body: { name: "John Doe", email: "john@example.com" } },
    { name: "Get All Users", method: "GET", path: "/users" },
    { name: "Get User by ID", method: "GET", path: "/users/1" },
    { name: "Update User", method: "PATCH", path: "/users/1", body: { role: "FPO_ADMIN" } }
  ],
  "Farmers": [
    { name: "Register Farmer", method: "POST", path: "/farmers/register", body: { name: "Farmer John", mobile: "9876543211", villageId: "v1" } },
    { name: "Get Current Profile", method: "GET", path: "/farmers/profile" },
    { name: "Get Farmer by ID", method: "GET", path: "/farmers/1" },
    { name: "Update Farmer", method: "PUT", path: "/farmers/1", body: { name: "Farmer John Updated" } },
    { name: "List All Farmers", method: "GET", path: "/farmers" },
    { name: "Transaction History", method: "GET", path: "/farmers/1/transactions" },
    { name: "Deactivate Farmer", method: "PATCH", path: "/farmers/1/deactivate" }
  ],
  "FPOs": [
    { name: "Create FPO", method: "POST", path: "/fpos", body: { name: "New FPO", district: "District X" } },
    { name: "List FPOs", method: "GET", path: "/fpos" },
    { name: "Get FPO by ID", method: "GET", path: "/fpos/1" },
    { name: "Update FPO", method: "PUT", path: "/fpos/1", body: { name: "Updated FPO" } },
    { name: "Get FPO Farmers", method: "GET", path: "/fpos/1/farmers" },
    { name: "Get FPO Stats", method: "GET", path: "/fpos/1/stats" }
  ],
  "Demands": [
    { name: "Create Demand", method: "POST", path: "/demands", body: { produceId: "p1", quantity: 100 } },
    { name: "List Demands", method: "GET", path: "/demands" },
    { name: "Get Aggregation", method: "GET", path: "/demands/aggregation" },
    { name: "My Demands", method: "GET", path: "/demands/my-demands" },
    { name: "Get Demand by ID", method: "GET", path: "/demands/1" },
    { name: "Update Status", method: "PATCH", path: "/demands/1/status", body: { status: "APPROVED" } }
  ],
  "Suppliers": [
    { name: "Register Supplier", method: "POST", path: "/suppliers/register", body: { name: "Supplier X", mobile: "9876543212" } },
    { name: "List Suppliers", method: "GET", path: "/suppliers" },
    { name: "Get Supplier by ID", method: "GET", path: "/suppliers/1" },
    { name: "Update Supplier", method: "PUT", path: "/suppliers/1", body: { name: "Supplier X Updated" } },
    { name: "Add Product", method: "POST", path: "/suppliers/1/products", body: { name: "Product A", price: 50 } },
    { name: "Get Products", method: "GET", path: "/suppliers/1/products" },
    { name: "Update Product", method: "PUT", path: "/suppliers/products/p1", body: { price: 55 } },
    { name: "Submit Quotation", method: "POST", path: "/suppliers/quotations", body: { demandId: "d1", price: 45 } },
    { name: "List Quotations", method: "GET", path: "/suppliers/quotations/list" }
  ],
  "Buyers": [
    { name: "Register Buyer", method: "POST", path: "/buyers/register", body: { name: "Buyer Y", mobile: "9876543213" } },
    { name: "List Buyers", method: "GET", path: "/buyers" },
    { name: "Get Buyer by ID", method: "GET", path: "/buyers/1" },
    { name: "Update Buyer", method: "PUT", path: "/buyers/1", body: { name: "Buyer Y Updated" } },
    { name: "Get Buyer Orders", method: "GET", path: "/buyers/1/orders" },
    { name: "Get Buyer Payments", method: "GET", path: "/buyers/1/payments" }
  ],
  "Inventory": [
    { name: "List Inventory", method: "GET", path: "/inventory" },
    { name: "Create Item", method: "POST", path: "/inventory", body: { name: "Fertilizer", quantity: 500 } },
    { name: "Get Alerts", method: "GET", path: "/inventory/alerts" },
    { name: "Get Item by ID", method: "GET", path: "/inventory/1" },
    { name: "Update Item", method: "PUT", path: "/inventory/1", body: { quantity: 600 } },
    { name: "Record Movement", method: "POST", path: "/inventory/1/movement", body: { type: "IN", quantity: 100 } },
    { name: "Get Movements", method: "GET", path: "/inventory/1/movements" }
  ],
  "Produce": [
    { name: "Create Listing", method: "POST", path: "/produce", body: { name: "Wheat", quantity: 200, price: 20 } },
    { name: "List Produce", method: "GET", path: "/produce" },
    { name: "Get Produce by ID", method: "GET", path: "/produce/1" },
    { name: "Update Produce", method: "PUT", path: "/produce/1", body: { quantity: 250 } },
    { name: "Toggle Availability", method: "PATCH", path: "/produce/1/availability" }
  ],
  "Sales": [
    { name: "Create Order", method: "POST", path: "/sales/orders", body: { produceId: "p1", quantity: 50 } },
    { name: "List Orders", method: "GET", path: "/sales/orders" },
    { name: "Get Order by ID", method: "GET", path: "/sales/orders/1" },
    { name: "Update Status", method: "PATCH", path: "/sales/orders/1/status", body: { status: "CONFIRMED" } },
    { name: "Dispatch Order", method: "PATCH", path: "/sales/orders/1/dispatch" },
    { name: "Confirm Delivery", method: "PATCH", path: "/sales/orders/1/deliver" }
  ],
  "Procurement": [
    { name: "Create PO", method: "POST", path: "/procurement/po", body: { supplierId: "s1", items: [] } },
    { name: "List POs", method: "GET", path: "/procurement/po" },
    { name: "Get PO by ID", method: "GET", path: "/procurement/po/1" },
    { name: "Update PO Status", method: "PATCH", path: "/procurement/po/1/status", body: { status: "CONFIRMED" } },
    { name: "Approve PO", method: "PATCH", path: "/procurement/po/1/approve" },
    { name: "Create GRN", method: "POST", path: "/procurement/grn", body: { poId: "po1", receivedItems: [] } },
    { name: "List GRNs", method: "GET", path: "/procurement/grn" },
    { name: "Get GRN by ID", method: "GET", path: "/procurement/grn/1" }
  ],
  "Finance": [
    { name: "Create Invoice", method: "POST", path: "/finance/invoices", body: { orderId: "o1", amount: 1000 } },
    { name: "List Invoices", method: "GET", path: "/finance/invoices" },
    { name: "Get Invoice", method: "GET", path: "/finance/invoices/1" },
    { name: "Record Payment", method: "POST", path: "/finance/payments", body: { invoiceId: "i1", amount: 1000 } },
    { name: "List Payments", method: "GET", path: "/finance/payments" },
    { name: "Get Ledger", method: "GET", path: "/finance/ledger" },
    { name: "Get Summary", method: "GET", path: "/finance/summary" }
  ],
  "Dashboard": [
    { name: "CEO Dashboard", method: "GET", path: "/dashboard/ceo" },
    { name: "Operations Dashboard", method: "GET", path: "/dashboard/operations" },
    { name: "Farmer Report", method: "GET", path: "/dashboard/farmer-report" },
    { name: "Crop Sales", method: "GET", path: "/dashboard/crop-sales" },
    { name: "Procurement Report", method: "GET", path: "/dashboard/procurement-report" },
    { name: "Village Performance", method: "GET", path: "/dashboard/village-performance" }
  ],
  "Notifications": [
    { name: "Get Notifications", method: "GET", path: "/notifications" },
    { name: "Mark Read", method: "PATCH", path: "/notifications/1/read" },
    { name: "Mark All Read", method: "PATCH", path: "/notifications/read-all" }
  ],
  "Reports": [
    { name: "Request Report", method: "POST", path: "/reports/request", body: { type: "SALES", format: "CSV" } },
    { name: "Get Report Status", method: "GET", path: "/reports/status/1" }
  ],
  "Audit": [
    { name: "Get Audit Logs", method: "GET", path: "/audit" }
  ],
  "Health": [
    { name: "Get Health", method: "GET", path: "/health" }
  ]
};

// Generate Folder Version
const folderCollection = {
  info: {
    name: "BaifFPO API Collection",
    description: "Complete Postman collection for BaifFPO API with folders",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  variable: [
    { key: "baseUrl", value: "http://localhost:5000/api/v1", type: "string" },
    { key: "token", value: "your-jwt-token-here", type: "string" }
  ],
  auth: {
    type: "bearer",
    bearer: [{ key: "token", value: "{{token}}", type: "string" }]
  },
  item: []
};

for (const [modName, endpoints] of Object.entries(modules)) {
  const folder = {
    name: modName,
    item: endpoints.map(ep => {
      const req = {
        name: ep.name,
        request: {
          method: ep.method,
          header: [{ key: "Content-Type", value: "application/json" }],
          url: `{{baseUrl}}${ep.path}`
        }
      };
      if (ep.body) {
        req.request.body = {
          mode: "raw",
          raw: JSON.stringify(ep.body, null, 2)
        };
      }
      return req;
    })
  };
  folderCollection.item.push(folder);
}

fs.writeFileSync('baif_fpo_postman_collection.json', JSON.stringify(folderCollection, null, 2));

// Generate Flat Version
const flatCollection = {
  info: {
    name: "BaifFPO API Collection (Flat)",
    description: "Complete Postman collection for BaifFPO API (Flat list)",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  variable: [
    { key: "baseUrl", value: "http://localhost:5000/api/v1", type: "string" },
    { key: "token", value: "your-jwt-token-here", type: "string" }
  ],
  auth: {
    type: "bearer",
    bearer: [{ key: "token", value: "{{token}}", type: "string" }]
  },
  item: []
};

for (const [modName, endpoints] of Object.entries(modules)) {
  for (const ep of endpoints) {
    const req = {
      name: `[${modName}] ${ep.name}`,
      request: {
        method: ep.method,
        header: [{ key: "Content-Type", value: "application/json" }],
        url: `{{baseUrl}}${ep.path}`
      }
    };
    if (ep.body) {
      req.request.body = {
        mode: "raw",
        raw: JSON.stringify(ep.body, null, 2)
      };
    }
    flatCollection.item.push(req);
  }
}

fs.writeFileSync('baif_fpo_postman_collection_flat.json', JSON.stringify(flatCollection, null, 2));
console.log('Both collections generated!');
