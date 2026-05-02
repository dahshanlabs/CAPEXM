import { db } from "@workspace/db";
import {
  usersTable,
  projectsTable,
  capexItemsTable,
  budgetRequestsTable,
  reallocationsTable,
  purchaseOrdersTable,
  paymentRequestsTable,
  forecastsTable,
  activityLogTable,
} from "@workspace/db";

async function seed() {
  console.log("Seeding database...");

  // Users
  const [alice, bob, carol, dave, eve] = await db
    .insert(usersTable)
    .values([
      { name: "Alice Chen", email: "alice@company.com", role: "budget_controller", department: "Finance", isActive: true },
      { name: "Bob Martinez", email: "bob@company.com", role: "owner", department: "IT", isActive: true },
      { name: "Carol Smith", email: "carol@company.com", role: "owner", department: "Operations", isActive: true },
      { name: "Dave Kim", email: "dave@company.com", role: "view_only", department: "Procurement", isActive: true },
      { name: "Eve Johnson", email: "eve@company.com", role: "budget_controller", department: "Finance", isActive: true },
    ])
    .returning();

  console.log("Users seeded:", alice.id, bob.id, carol.id, dave.id, eve.id);

  // Projects
  const [projA, projB, projC] = await db
    .insert(projectsTable)
    .values([
      {
        projectCode: "PRJ-2025-001",
        name: "Global IT Infrastructure Upgrade",
        description: "Upgrade of all servers, networking, and endpoint devices across HQ and branches",
        department: "IT",
        year: 2025,
        status: "active",
        ownerId: bob.id,
      },
      {
        projectCode: "PRJ-2025-002",
        name: "Office Renovation — Building A",
        description: "Full interior renovation of Building A including HVAC, electrical, and fitout",
        department: "Operations",
        year: 2025,
        status: "active",
        ownerId: carol.id,
      },
      {
        projectCode: "PRJ-2025-003",
        name: "ERP System Migration",
        description: "Migration from legacy ERP to SAP S/4HANA including consulting and training",
        department: "IT",
        year: 2025,
        status: "on_hold",
        ownerId: bob.id,
      },
    ])
    .returning();

  console.log("Projects seeded:", projA.id, projB.id, projC.id);

  // CAPEX Items
  const [cap1, cap1a, cap1b, cap2, cap3, cap3a, cap4, cap5] = await db
    .insert(capexItemsTable)
    .values([
      {
        capexCode: "CAP-2025-001",
        projectId: projA.id,
        description: "Server Hardware Refresh",
        category: "Hardware",
        approvedBudget: "850000.00",
        year: 2025,
        status: "active",
        ownerId: bob.id,
      },
      {
        capexCode: "CAP-2025-001A",
        projectId: projA.id,
        parentCapexId: null, // will be set after insert
        description: "Data Center Servers",
        category: "Hardware",
        approvedBudget: "520000.00",
        year: 2025,
        status: "active",
        ownerId: bob.id,
      },
      {
        capexCode: "CAP-2025-001B",
        projectId: projA.id,
        description: "Network Switches & Routers",
        category: "Hardware",
        approvedBudget: "330000.00",
        year: 2025,
        status: "active",
        ownerId: bob.id,
      },
      {
        capexCode: "CAP-2025-002",
        projectId: projA.id,
        description: "Software Licenses & Cloud",
        category: "Software",
        approvedBudget: "420000.00",
        year: 2025,
        status: "active",
        ownerId: bob.id,
      },
      {
        capexCode: "CAP-2025-003",
        projectId: projB.id,
        description: "Structural & MEP Works",
        category: "Construction",
        approvedBudget: "1200000.00",
        year: 2025,
        status: "active",
        ownerId: carol.id,
      },
      {
        capexCode: "CAP-2025-003A",
        projectId: projB.id,
        description: "HVAC System Replacement",
        category: "Construction",
        approvedBudget: "380000.00",
        year: 2025,
        status: "active",
        ownerId: carol.id,
      },
      {
        capexCode: "CAP-2025-004",
        projectId: projB.id,
        description: "Furniture & Interior Fitout",
        category: "Fitout",
        approvedBudget: "340000.00",
        year: 2025,
        status: "active",
        ownerId: carol.id,
      },
      {
        capexCode: "CAP-2025-005",
        projectId: projC.id,
        description: "ERP Consulting & Implementation",
        category: "Services",
        approvedBudget: "950000.00",
        year: 2025,
        status: "on_hold",
        ownerId: bob.id,
      },
    ])
    .returning();

  // Set parent IDs for sub-lines
  await db
    .update(capexItemsTable)
    .set({ parentCapexId: cap1.id })
    .execute();
  // Actually only update cap1a and cap1b
  const [capexItems] = await Promise.all([
    db.update(capexItemsTable).set({ parentCapexId: cap1.id }).where(
      // @ts-ignore
      (t: any) => t.id === cap1a.id
    ),
  ]);

  // Use direct SQL for parent setting
  await db.execute(
    // @ts-ignore
    `UPDATE capex_items SET parent_capex_id = ${cap1.id} WHERE id IN (${cap1a.id}, ${cap1b.id})`
  );
  await db.execute(
    // @ts-ignore
    `UPDATE capex_items SET parent_capex_id = ${cap3.id} WHERE id = ${cap3a.id}`
  );

  console.log("CAPEX items seeded");

  // Purchase Orders
  const [po1, po2, po3, po4, po5] = await db
    .insert(purchaseOrdersTable)
    .values([
      {
        poNumber: "PO-2025-0001",
        capexId: cap1a.id,
        vendorName: "Dell Technologies",
        vendorEmail: "sales@dell.com",
        description: "48x PowerEdge R750 Rack Servers",
        amount: "480000.00",
        status: "paid",
        poDate: "2025-01-15",
        expectedDelivery: "2025-03-01",
        createdById: bob.id,
        notes: "Includes 3-year ProSupport warranty",
      },
      {
        poNumber: "PO-2025-0002",
        capexId: cap1b.id,
        vendorName: "Cisco Systems",
        vendorEmail: "orders@cisco.com",
        description: "Catalyst 9000 Series switches and ASR routers",
        amount: "295000.00",
        status: "committed",
        poDate: "2025-02-01",
        expectedDelivery: "2025-04-15",
        createdById: bob.id,
        notes: "Smartnet licensing included",
      },
      {
        poNumber: "PO-2025-0003",
        capexId: cap2.id,
        vendorName: "Microsoft",
        vendorEmail: "enterprise@microsoft.com",
        description: "M365 E5 + Azure Reserved Instances (3-year)",
        amount: "380000.00",
        status: "committed",
        poDate: "2025-02-10",
        createdById: bob.id,
      },
      {
        poNumber: "PO-2025-0004",
        capexId: cap3.id,
        vendorName: "BuildRight Construction LLC",
        vendorEmail: "projects@buildright.com",
        description: "Phase 1: Structural works, electrical, plumbing",
        amount: "720000.00",
        status: "partially_paid",
        poDate: "2025-01-20",
        expectedDelivery: "2025-06-30",
        createdById: carol.id,
        notes: "Payment milestones: 40% upfront, 30% mid, 30% completion",
      },
      {
        poNumber: "PO-2025-0005",
        capexId: cap4.id,
        vendorName: "Herman Miller Furniture",
        vendorEmail: "commercial@hermanmiller.com",
        description: "Open plan workstations, conference furniture, lounge",
        amount: "285000.00",
        status: "draft",
        poDate: "2025-04-01",
        createdById: carol.id,
      },
    ])
    .returning();

  console.log("Purchase orders seeded");

  // Payment Requests
  await db.insert(paymentRequestsTable).values([
    {
      purchaseOrderId: po1.id,
      amount: "480000.00",
      swiftReference: "SWIFT-2025-001-DELL",
      status: "completed",
      requestedById: bob.id,
      bankDetails: "Bank: Deutsche Bank\nIBAN: DE89370400440532013000\nSWIFT: DEUTDEDB",
      notes: "Full payment — delivery confirmed",
      sentAt: new Date("2025-01-20"),
      completedAt: new Date("2025-01-22"),
    },
    {
      purchaseOrderId: po4.id,
      amount: "288000.00",
      swiftReference: "SWIFT-2025-004A-BR",
      status: "completed",
      requestedById: carol.id,
      bankDetails: "Bank: JPMorgan Chase\nAccount: 987654321\nRouting: 021000021",
      notes: "40% upfront milestone payment",
      sentAt: new Date("2025-02-01"),
      completedAt: new Date("2025-02-03"),
    },
    {
      purchaseOrderId: po4.id,
      amount: "216000.00",
      status: "pending",
      requestedById: carol.id,
      bankDetails: "Bank: JPMorgan Chase\nAccount: 987654321\nRouting: 021000021",
      notes: "30% mid-project milestone — works 60% complete",
    },
  ]);

  console.log("Payment requests seeded");

  // Budget Requests
  const [br1, br2, br3] = await db
    .insert(budgetRequestsTable)
    .values([
      {
        capexId: cap1a.id,
        requestedById: bob.id,
        amount: "45000.00",
        purpose: "Additional storage expansion — 200TB NAS for backup",
        vendorName: "NetApp",
        status: "approved",
        workflowStep: "approved",
        approvedById: alice.id,
        approvedAt: new Date("2025-02-15"),
        notes: "Required for compliance with new data retention policy",
      },
      {
        capexId: cap2.id,
        requestedById: bob.id,
        amount: "28500.00",
        purpose: "Cybersecurity platform — CrowdStrike Falcon Enterprise",
        vendorName: "CrowdStrike",
        status: "pending",
        workflowStep: "submitted",
        notes: "Recommended by CISO after Q1 security audit",
      },
      {
        capexId: cap3.id,
        requestedById: carol.id,
        amount: "65000.00",
        purpose: "Emergency structural survey — additional soil remediation found",
        vendorName: "GeoTech Engineers",
        status: "pending",
        workflowStep: "submitted",
        notes: "Urgent: site work has paused pending this approval",
      },
    ])
    .returning();

  console.log("Budget requests seeded");

  // Reallocations
  await db.insert(reallocationsTable).values([
    {
      fromCapexId: cap1a.id,
      toCapexId: cap1b.id,
      amount: "40000.00",
      reason: "Server procurement came in under budget due to volume discount; reallocating to network equipment where scope expanded",
      status: "approved",
      requestedById: bob.id,
      approvedById: alice.id,
      approvedAt: new Date("2025-03-01"),
    },
    {
      fromCapexId: cap4.id,
      toCapexId: cap3.id,
      amount: "55000.00",
      reason: "Furniture selection reduced; budget needed for unexpected structural findings",
      status: "pending",
      requestedById: carol.id,
    },
  ]);

  console.log("Reallocations seeded");

  // Forecasts
  await db.insert(forecastsTable).values([
    {
      capexId: cap1a.id,
      year: 2025,
      quarter: 1,
      month1: "160000.00",
      month2: "180000.00",
      month3: "140000.00",
      submittedById: bob.id,
      status: "approved",
      submittedAt: new Date("2025-01-05"),
    },
    {
      capexId: cap1b.id,
      year: 2025,
      quarter: 1,
      month1: "0.00",
      month2: "100000.00",
      month3: "195000.00",
      submittedById: bob.id,
      status: "approved",
      submittedAt: new Date("2025-01-05"),
    },
    {
      capexId: cap2.id,
      year: 2025,
      quarter: 1,
      month1: "0.00",
      month2: "190000.00",
      month3: "190000.00",
      submittedById: bob.id,
      status: "submitted",
      submittedAt: new Date("2025-01-08"),
    },
    {
      capexId: cap3.id,
      year: 2025,
      quarter: 2,
      month1: "240000.00",
      month2: "240000.00",
      month3: "240000.00",
      submittedById: carol.id,
      status: "submitted",
      submittedAt: new Date("2025-04-01"),
    },
    {
      capexId: cap4.id,
      year: 2025,
      quarter: 2,
      month1: "95000.00",
      month2: "95000.00",
      month3: "95000.00",
      submittedById: carol.id,
      status: "draft",
      submittedAt: new Date("2025-04-01"),
    },
  ]);

  console.log("Forecasts seeded");

  // Activity log
  await db.insert(activityLogTable).values([
    { type: "po_created", description: "PO-2025-0001 created for Dell Technologies", entityType: "purchase_order", entityId: po1.id, userId: bob.id, amount: "480000.00", status: "paid" },
    { type: "po_created", description: "PO-2025-0002 created for Cisco Systems", entityType: "purchase_order", entityId: po2.id, userId: bob.id, amount: "295000.00", status: "committed" },
    { type: "budget_request_created", description: "Budget request submitted — CrowdStrike Falcon", entityType: "budget_request", entityId: br2.id, userId: bob.id, amount: "28500.00", status: "pending" },
    { type: "budget_request_approved", description: "Budget request approved — NetApp storage", entityType: "budget_request", entityId: br1.id, userId: alice.id, amount: "45000.00", status: "approved" },
    { type: "reallocation_created", description: "Reallocation request: CAP-2025-001A → CAP-2025-001B", entityType: "reallocation", entityId: 1, userId: bob.id, amount: "40000.00", status: "pending" },
    { type: "budget_request_created", description: "Budget request submitted — Emergency soil remediation", entityType: "budget_request", entityId: br3.id, userId: carol.id, amount: "65000.00", status: "pending" },
    { type: "payment_request_created", description: "Payment request submitted for PO-2025-0004 (milestone 2)", entityType: "payment_request", entityId: 3, userId: carol.id, amount: "216000.00", status: "pending" },
    { type: "po_created", description: "PO-2025-0004 created for BuildRight Construction", entityType: "purchase_order", entityId: po4.id, userId: carol.id, amount: "720000.00", status: "partially_paid" },
  ]);

  console.log("Activity log seeded");
  console.log("Seed complete!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
