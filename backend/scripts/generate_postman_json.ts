import * as fs from 'fs';

const collection = {
  info: {
    name: "BaifFPO API",
    description: "Full API collection for BaifFPO Platform",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  item: [
    {
      name: "Auth",
      item: [
        { name: "Login", method: "POST", path: "auth/login", body: { mobile: "1234567890", password: "password" } },
        { name: "Refresh Token", method: "POST", path: "auth/refresh", body: { refreshToken: "token" } },
        { name: "Logout", method: "POST", path: "auth/logout", body: {} },
        { name: "Request OTP", method: "POST", path: "auth/request-otp", body: { mobile: "1234567890" } }
      ]
    },
    {
      name: "Users",
      item: [
        { name: "Get My Profile", method: "GET", path: "users/me" },
        { name: "Update My Profile", method: "PATCH", path: "users/me", body: { fullName: "John Doe" } },
        { name: "Get All Users", method: "GET", path: "users" },
        { name: "Get User By ID", method: "GET", path: "users/:id" },
        { name: "Update User", method: "PATCH", path: "users/:id", body: { roles: ["FPO_ADMIN"] } }
      ]
    },
    {
      name: "Farmers",
      item: [
        { name: "Register Farmer", method: "POST", path: "farmers/register", body: { name: "Farmer Joe", mobile: "9876543210" } },
        { name: "Get Farmer Profile", method: "GET", path: "farmers/profile" },
        { name: "Get Farmer By ID", method: "GET", path: "farmers/:id" },
        { name: "Update Farmer", method: "PUT", path: "farmers/:id", body: { name: "Farmer Joe Updated" } },
        { name: "List Farmers", method: "GET", path: "farmers" },
        { name: "Farmer Transactions", method: "GET", path: "farmers/:id/transactions" },
        { name: "Deactivate Farmer", method: "PATCH", path: "farmers/:id/deactivate" }
      ]
    },
    {
      name: "FPOs",
      item: [
        { name: "Create FPO", method: "POST", path: "fpos", body: { name: "New FPO", location: "Pune" } },
        { name: "List FPOs", method: "GET", path: "fpos" },
        { name: "Get FPO By ID", method: "GET", path: "fpos/:id" },
        { name: "Update FPO", method: "PUT", path: "fpos/:id", body: { name: "Updated FPO" } },
        { name: "Get FPO Farmers", method: "GET", path: "fpos/:id/farmers" },
        { name: "Get FPO Stats", method: "GET", path: "fpos/:id/stats" }
      ]
    },
    {
      name: "Demands",
      item: [
        { name: "Create Demand", method: "POST", path: "demands", body: { cropId: "123", quantity: 100 } },
        { name: "List Demands", method: "GET", path: "demands" },
        { name: "Aggregate Demands", method: "GET", path: "demands/aggregation" },
        { name: "My Demands", method: "GET", path: "demands/my-demands" },
        { name: "Get Demand By ID", method: "GET", path: "demands/:id" },
        { name: "Update Demand Status", method: "PATCH", path: "demands/:id/status", body: { status: "APPROVED" } }
      ]
    },
    {
      name: "Suppliers",
      item: [
        { name: "Register Supplier", method: "POST", path: "suppliers/register", body: { name: "Supplier Inc", mobile: "1122334455" } },
        { name: "List Suppliers", method: "GET", path: "suppliers" },
        { name: "Get Supplier By ID", method: "GET", path: "suppliers/:id" },
        { name: "Update Supplier", method: "PUT", path: "suppliers/:id", body: { name: "Supplier Inc Updated" } },
        { name: "Add Product", method: "POST", path: "suppliers/:id/products", body: { name: "Fertilizer", price: 500 } },
        { name: "Get Products", method: "GET", path: "suppliers/:id/products" },
        { name: "Update Product", method: "PUT", path: "suppliers/products/:productId", body: { price: 550 } },
        { name: "Submit Quotation", method: "POST", path: "suppliers/quotations", body: { demandId: "123", price: 450 } },
        { name: "List Quotations", method: "GET", path: "suppliers/quotations/list" }
      ]
    },
    {
      name: "Buyers",
      item: [
        { name: "Register Buyer", method: "POST", path: "buyers/register", body: { name: "Buyer Corp", mobile: "5544332211" } },
        { name: "List Buyers", method: "GET", path: "buyers" },
        { name: "Get Buyer By ID", method: "GET", path: "buyers/:id" },
        { name: "Update Buyer", method: "PUT", path: "buyers/:id", body: { name: "Buyer Corp Updated" } },
        { name: "Get Buyer Orders", method: "GET", path: "buyers/:id/orders" },
        { name: "Get Buyer Payments", method: "GET", path: "buyers/:id/payments" }
      ]
    },
    {
      name: "Inventory",
      item: [
        { name: "List Inventory", method: "GET", path: "inventory" },
        { name: "Create Inventory Item", method: "POST", path: "inventory", body: { productId: "123", quantity: 1000 } },
        { name: "Get Stock Alerts", method: "GET", path: "inventory/alerts" },
        { name: "Get Inventory Item", method: "GET", path: "inventory/:id" },
        { name: "Update Inventory", method: "PUT", path: "inventory/:id", body: { quantity: 1200 } },
        { name: "Record Movement", method: "POST", path: "inventory/:id/movement", body: { type: "IN", quantity: 200 } },
        { name: "Get Movements", method: "GET", path: "inventory/:id/movements" }
      ]
    },
    {
      name: "Produce",
      item: [
        { name: "Create Produce Listing", method: "POST", path: "produce", body: { name: "Wheat", quantity: 500, price: 20 } },
        { name: "List Produce", method: "GET", path: "produce" },
        { name: "Get Produce By ID", method: "GET", path: "produce/:id" },
        { name: "Update Produce", method: "PUT", path: "produce/:id", body: { price: 22 } },
        { name: "Toggle Availability", method: "PATCH", path: "produce/:id/availability", body: { isAvailable: false } }
      ]
    },
    {
      name: "Sales",
      item: [
        { name: "Create Sales Order", method: "POST", path: "sales/orders", body: { produceId: "123", quantity: 100 } },
        { name: "List Sales Orders", method: "GET", path: "sales/orders" },
        { name: "Get Sales Order", method: "GET", path: "sales/orders/:id" },
        { name: "Update Order Status", method: "PATCH", path: "sales/orders/:id/status", body: { status: "SHIPPED" } },
        { name: "Dispatch Order", method: "PATCH", path: "sales/orders/:id/dispatch", body: { trackingId: "XYZ123" } },
        { name: "Deliver Order", method: "PATCH", path: "sales/orders/:id/deliver", body: {} }
      ]
    },
    {
      name: "Procurement",
      item: [
        { name: "Create Purchase Order", method: "POST", path: "procurement/po", body: { supplierId: "123", items: [] } },
        { name: "List POs", method: "GET", path: "procurement/po" },
        { name: "Get PO", method: "GET", path: "procurement/po/:id" },
        { name: "Update PO Status", method: "PATCH", path: "procurement/po/:id/status", body: { status: "RECEIVED" } },
        { name: "Approve PO", method: "PATCH", path: "procurement/po/:id/approve", body: {} },
        { name: "Create GRN", method: "POST", path: "procurement/grn", body: { poId: "123", itemsReceived: [] } },
        { name: "List GRNs", method: "GET", path: "procurement/grn" },
        { name: "Get GRN", method: "GET", path: "procurement/grn/:id" }
      ]
    },
    {
      name: "Finance",
      item: [
        { name: "Create Invoice", method: "POST", path: "finance/invoices", body: { orderId: "123", amount: 5000 } },
        { name: "List Invoices", method: "GET", path: "finance/invoices" },
        { name: "Get Invoice", method: "GET", path: "finance/invoices/:id" },
        { name: "Record Payment", method: "POST", path: "finance/payments", body: { invoiceId: "123", amount: 5000, method: "CASH" } },
        { name: "List Payments", method: "GET", path: "finance/payments" },
        { name: "Get Ledger", method: "GET", path: "finance/ledger" },
        { name: "Get Financial Summary", method: "GET", path: "finance/summary" }
      ]
    },
    {
      name: "Dashboard",
      item: [
        { name: "CEO Dashboard", method: "GET", path: "dashboard/ceo" },
        { name: "Operations Dashboard", method: "GET", path: "dashboard/operations" },
        { name: "Farmer Report", method: "GET", path: "dashboard/farmer-report" },
        { name: "Crop Sales Report", method: "GET", path: "dashboard/crop-sales" },
        { name: "Procurement Report", method: "GET", path: "dashboard/procurement-report" },
        { name: "Village Performance", method: "GET", path: "dashboard/village-performance" }
      ]
    },
    {
      name: "Notifications",
      item: [
        { name: "Get My Notifications", method: "GET", path: "notifications" },
        { name: "Mark As Read", method: "PATCH", path: "notifications/:id/read" },
        { name: "Mark All As Read", method: "PATCH", path: "notifications/read-all" }
      ]
    },
    {
      name: "Reports",
      item: [
        { name: "Request Report", method: "POST", path: "reports/request", body: { type: "FINANCIAL", format: "PDF" } },
        { name: "Get Report Status", method: "GET", path: "reports/status/:jobId" }
      ]
    },
    {
      name: "Audit",
      item: [
        { name: "Get Audit Logs", method: "GET", path: "audit" }
      ]
    },
    {
      name: "Health",
      item: [
        { name: "Health Check", method: "GET", path: "health" }
      ]
    }
  ],
  variable: [
    {
      key: "base_url",
      value: "http://localhost:5000",
      type: "string"
    }
  ]
};

// Transform to Postman Schema
const postmanCollection = {
  info: collection.info,
  item: collection.item.map(folder => ({
    name: folder.name,
    item: folder.item.map(req => ({
      name: req.name,
      request: {
        method: req.method,
        header: req.body ? [{ key: "Content-Type", value: "application/json" }] : [],
        body: req.body ? {
          mode: "raw",
          raw: JSON.stringify(req.body, null, 2)
        } : undefined,
        url: {
          raw: `{{base_url}}/api/v1/${req.path}`,
          host: ["{{base_url}}"],
          path: ["api", "v1", ...req.path.split('/')]
        }
      }
    }))
  })),
  variable: collection.variable
};

fs.writeFileSync('postman_collection.json', JSON.stringify(postmanCollection, null, 2));
console.log('Postman collection generated successfully!');
