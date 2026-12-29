/* =====================================================================
   Vaikunth Desk · Vaikunth_Update.sql  (the ONE database script)

   Run this single file to create or update the whole database. It is safe to run again and again:
     - creates every table that is missing (all names start with Vaikunth_),
     - renames tables from the older vk_ scripts to Vaikunth_ (data is kept),
     - adds columns that newer versions need,
     - creates or replaces every stored procedure (Vaikunth_...).

   How to run: open it in SSMS / Azure Data Studio connected to your database and press Execute
   (or: sqlcmd -S <server> -d <database> -i Vaikunth_Update.sql).
   Then set ConnectionStrings:Default in each app's appsettings.json and open /setup once
   to create the super admin.

   All six file apps (Akshara Pages, Vishwaroopa Slides, Hrishikesha Workbook, Shashwat Reader, Dhruva Planner, Ananta Canvas)
   share this one database.
   Every client company is a row in Vaikunth_Tenants; everything a client owns carries its TenantId.

   WHAT IS IN THE DATABASE AND WHAT IS ON THE SERVER
   -------------------------------------------------
   Database: clients, plans, users, passwords (hashed), profile photos, password links, and the LIST of files.
   Server:   the content of every document, deck, workbook, PDF and project, as a file in the folder set in the site's
             appsettings.json  "Storage": { "RootPath": "D:\\VaikunthFiles" }  (empty = App_Data\VaikunthFiles
             in the folder where the app is hosted).

   Vaikunth_Documents keeps one row per file: FileName, who created it and when, who updated it and when,
   IsDeleted, the size, and StoragePath = where the content is, relative to RootPath:
       {client id}/Pages/{file id}.json       Akshara Pages (Word): the page (its HTML) and page size
       {client id}/Workbook/{file id}.json    Hrishikesha Workbook (Excel): sheets → cells (value or =formula + format)
       {client id}/Slides/{file id}.json      Vishwaroopa Slides (PowerPoint): theme, slides → boxes, pictures, notes
       {client id}/Reader/{file id}.json      Shashwat Reader (PDF): the PDF itself (base64), notes, bookmarks, last page
       {client id}/Planner/{file id}.json     Dhruva Planner (projects): dates, board columns, tasks (owner, dates, progress)
       {client id}/Canvas/{file id}.json      Ananta Canvas (diagrams): pages, shapes, lines, layers, comments
   The exact JSON shapes are the classes in Vaikunth.DtoLibrary/DocumentDtos.cs.
   SizeBytes counts towards the client's storage quota.

   Upgrading a database where file content was still inside Vaikunth_Documents.Content: this script moves the
   content into the table Vaikunth_DocumentsToMove and drops the column; each app then writes those files
   to the storage folder the next time it starts, and the table is removed once it is empty.
   ===================================================================== */
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
GO

/* =========================== 1. old names =========================== */
/* Databases made with the first scripts used vk_ names: rename them, keeping the data. */
IF OBJECT_ID(N'dbo.vk_Plans', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.Vaikunth_Plans', N'U') IS NULL
    EXEC sp_rename N'dbo.vk_Plans', N'Vaikunth_Plans';
IF OBJECT_ID(N'dbo.vk_Tenants', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.Vaikunth_Tenants', N'U') IS NULL
    EXEC sp_rename N'dbo.vk_Tenants', N'Vaikunth_Tenants';
IF OBJECT_ID(N'dbo.vk_Users', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.Vaikunth_Users', N'U') IS NULL
    EXEC sp_rename N'dbo.vk_Users', N'Vaikunth_Users';
IF OBJECT_ID(N'dbo.vk_PasswordLinks', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.Vaikunth_PasswordLinks', N'U') IS NULL
    EXEC sp_rename N'dbo.vk_PasswordLinks', N'Vaikunth_PasswordLinks';
IF OBJECT_ID(N'dbo.vk_Documents', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.Vaikunth_Documents', N'U') IS NULL
    EXEC sp_rename N'dbo.vk_Documents', N'Vaikunth_Documents';
IF OBJECT_ID(N'dbo.vk_DocumentShares', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.Vaikunth_DocumentShares', N'U') IS NULL
    EXEC sp_rename N'dbo.vk_DocumentShares', N'Vaikunth_DocumentShares';
IF OBJECT_ID(N'dbo.vk_DocumentStars', N'U') IS NOT NULL AND OBJECT_ID(N'dbo.Vaikunth_DocumentStars', N'U') IS NULL
    EXEC sp_rename N'dbo.vk_DocumentStars', N'Vaikunth_DocumentStars';
GO

/* Older Vaikunth_Documents column names → the new ones (data is kept). */
IF COL_LENGTH(N'dbo.Vaikunth_Documents', N'Title') IS NOT NULL AND COL_LENGTH(N'dbo.Vaikunth_Documents', N'FileName') IS NULL
    EXEC sp_rename N'dbo.Vaikunth_Documents.Title', N'FileName', N'COLUMN';
IF COL_LENGTH(N'dbo.Vaikunth_Documents', N'OwnerId') IS NOT NULL AND COL_LENGTH(N'dbo.Vaikunth_Documents', N'CreatedBy') IS NULL
    EXEC sp_rename N'dbo.Vaikunth_Documents.OwnerId', N'CreatedBy', N'COLUMN';
IF COL_LENGTH(N'dbo.Vaikunth_Documents', N'ModifiedUtc') IS NOT NULL AND COL_LENGTH(N'dbo.Vaikunth_Documents', N'UpdatedUtc') IS NULL
    EXEC sp_rename N'dbo.Vaikunth_Documents.ModifiedUtc', N'UpdatedUtc', N'COLUMN';
IF COL_LENGTH(N'dbo.Vaikunth_Documents', N'ModifiedBy') IS NOT NULL AND COL_LENGTH(N'dbo.Vaikunth_Documents', N'UpdatedBy') IS NULL
    EXEC sp_rename N'dbo.Vaikunth_Documents.ModifiedBy', N'UpdatedBy', N'COLUMN';
GO

/* ============================= 2. tables ============================ */
/* ---------- Plans: the limits a client buys ---------- */
IF OBJECT_ID(N'dbo.Vaikunth_Plans', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_Plans
(
    PlanId          INT              IDENTITY(1,1) NOT NULL CONSTRAINT PK_Vaikunth_Plans PRIMARY KEY,
    Name            NVARCHAR(50)     NOT NULL CONSTRAINT UX_Vaikunth_Plans_Name UNIQUE,
    MaxUsers        INT              NOT NULL,
    StorageQuotaMb  BIGINT           NOT NULL,
    AppsEnabled     TINYINT          NOT NULL CONSTRAINT DF_Vaikunth_Plans_Apps DEFAULT (255),  -- 1 Pages + 2 Workbook + 4 Slides + 8 Reader + 16 Planner + 32 Days + 64 Inbox + 128 Canvas
    PricePerUser    DECIMAL(10, 2)   NOT NULL CONSTRAINT DF_Vaikunth_Plans_Price DEFAULT (0)
);
GO
IF NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_Plans)
    INSERT dbo.Vaikunth_Plans (Name, MaxUsers, StorageQuotaMb, AppsEnabled, PricePerUser) VALUES
        (N'Starter', 10, 1024, 255, 0),
        (N'Business', 50, 10240, 255, 149),
        (N'Enterprise', 500, 102400, 255, 299);
GO

/* ---------- Tenants: one row per client company ---------- */
IF OBJECT_ID(N'dbo.Vaikunth_Tenants', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_Tenants
(
    TenantId                UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Vaikunth_Tenants PRIMARY KEY,
    Name                    NVARCHAR(120)    NOT NULL,
    Slug                    NVARCHAR(40)     NOT NULL CONSTRAINT UX_Vaikunth_Tenants_Slug UNIQUE,
    PlanId                  INT              NOT NULL CONSTRAINT FK_Vaikunth_Tenants_Plans REFERENCES dbo.Vaikunth_Plans(PlanId),
    AppsEnabled             TINYINT          NOT NULL CONSTRAINT DF_Vaikunth_Tenants_Apps DEFAULT (255),
    IsActive                BIT              NOT NULL CONSTRAINT DF_Vaikunth_Tenants_Active DEFAULT (1),
    MaxUsersOverride        INT              NULL,
    StorageQuotaMbOverride  BIGINT           NULL,
    StorageUsedBytes        BIGINT           NOT NULL CONSTRAINT DF_Vaikunth_Tenants_Storage DEFAULT (0),
    CreatedUtc              DATETIME2(3)     NOT NULL CONSTRAINT DF_Vaikunth_Tenants_Created DEFAULT (SYSUTCDATETIME())
);
GO

/* ---------- Users (TenantId NULL = Vaikunth Desk super admin) ---------- */
IF OBJECT_ID(N'dbo.Vaikunth_Users', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_Users
(
    UserId          UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Vaikunth_Users PRIMARY KEY,
    TenantId        UNIQUEIDENTIFIER NULL CONSTRAINT FK_Vaikunth_Users_Tenants REFERENCES dbo.Vaikunth_Tenants(TenantId),
    DisplayName     NVARCHAR(120)    NOT NULL,
    Email           NVARCHAR(200)    NOT NULL,          -- stored lower-case; one person, one email, one client
    PasswordHash    NVARCHAR(400)    NULL,              -- ASP.NET PasswordHasher (PBKDF2), never plain text. NULL = invited, hasn't set a password yet
    Role            NVARCHAR(20)     NOT NULL CONSTRAINT DF_Vaikunth_Users_Role DEFAULT (N'Member'),  -- SuperAdmin | TenantAdmin | Member
    AvatarTone      TINYINT          NOT NULL CONSTRAINT DF_Vaikunth_Users_Tone DEFAULT (0),
    IsActive        BIT              NOT NULL CONSTRAINT DF_Vaikunth_Users_Active DEFAULT (1),
    CreatedUtc      DATETIME2(3)     NOT NULL CONSTRAINT DF_Vaikunth_Users_Created DEFAULT (SYSUTCDATETIME()),
    LastLoginUtc    DATETIME2(3)     NULL,
    InvitedBy       UNIQUEIDENTIFIER NULL,
    PasswordSetUtc  DATETIME2(3)     NULL,
    Photo           VARBINARY(MAX)   NULL,              -- profile picture (PNG / JPEG / WebP, at most 2 MB)
    PhotoType       NVARCHAR(50)     NULL,
    PhotoUpdatedUtc DATETIME2(3)     NULL,
    Department      NVARCHAR(80)     NULL,              -- e.g. Sales, Finance (set by the client admin)
    JobTitle        NVARCHAR(80)     NULL,              -- e.g. Accountant. Role above is what they may do in Vaikunth Desk
    JoiningDate     DATE             NULL               -- the day they joined the company
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Vaikunth_Users_Email')
    CREATE UNIQUE INDEX UX_Vaikunth_Users_Email ON dbo.Vaikunth_Users(Email);
GO

/* ---------- One-time "set your password" links ----------
   Purpose 1 = welcome / invite (valid 7 days), 2 = forgot password (valid 2 hours).
   Only a SHA-256 hash of the link's secret is stored, so a copy of the database can't be used to sign in.
   A new link cancels the person's older unused links. */
IF OBJECT_ID(N'dbo.Vaikunth_PasswordLinks', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_PasswordLinks
(
    TokenHash       BINARY(32)       NOT NULL CONSTRAINT PK_Vaikunth_PasswordLinks PRIMARY KEY,
    UserId          UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Vaikunth_PasswordLinks_Users REFERENCES dbo.Vaikunth_Users(UserId) ON DELETE CASCADE,
    Purpose         TINYINT          NOT NULL,
    CreatedUtc      DATETIME2(0)     NOT NULL CONSTRAINT DF_Vaikunth_PasswordLinks_Created DEFAULT (SYSUTCDATETIME()),
    ExpiresUtc      DATETIME2(0)     NOT NULL,
    UsedUtc         DATETIME2(0)     NULL
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Vaikunth_PasswordLinks_User')
    CREATE INDEX IX_Vaikunth_PasswordLinks_User ON dbo.Vaikunth_PasswordLinks(UserId, CreatedUtc DESC);
GO

/* ---------- Documents: the LIST of files of all five apps. The content is a file on the server (see the top). ---------- */
IF OBJECT_ID(N'dbo.Vaikunth_Documents', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_Documents
(
    DocumentId      UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Vaikunth_Documents PRIMARY KEY,
    TenantId        UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Vaikunth_Documents_Tenants REFERENCES dbo.Vaikunth_Tenants(TenantId),
    AppKind         TINYINT          NOT NULL,          -- 1 Pages (Word) · 2 Workbook (Excel) · 3 Slides (PowerPoint) · 4 Reader (PDF) · 5 Planner (projects) · 8 Canvas (diagrams)
    FileName        NVARCHAR(200)    NOT NULL,          -- the name people see, e.g. "Quarterly review"
    StoragePath     NVARCHAR(400)    NOT NULL CONSTRAINT DF_Vaikunth_Documents_Path DEFAULT (N''),  -- relative to Storage:RootPath
    SizeBytes       BIGINT           NOT NULL CONSTRAINT DF_Vaikunth_Documents_Size DEFAULT (0),
    CreatedBy       UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Vaikunth_Documents_CreatedBy REFERENCES dbo.Vaikunth_Users(UserId),
    CreatedUtc      DATETIME2(3)     NOT NULL CONSTRAINT DF_Vaikunth_Documents_Created DEFAULT (SYSUTCDATETIME()),
    UpdatedBy       UNIQUEIDENTIFIER NULL,
    UpdatedUtc      DATETIME2(3)     NOT NULL CONSTRAINT DF_Vaikunth_Documents_Updated DEFAULT (SYSUTCDATETIME()),
    IsDeleted       BIT              NOT NULL CONSTRAINT DF_Vaikunth_Documents_Deleted DEFAULT (0),
    DeletedBy       UNIQUEIDENTIFIER NULL,
    DeletedUtc      DATETIME2(3)     NULL,
    CONSTRAINT CK_Vaikunth_Documents_AppKind CHECK (AppKind IN (1, 2, 3, 4, 5, 8))
);
GO

/* Upgrade to five apps (Shashwat Reader = 4 / flag 8, Dhruva Planner = 5 / flag 16). Runs once: while the
   AppKind check still allows only 1-3, plans and clients that had all three apps get the two new ones too,
   and the defaults become 31. A plan or client that had only some apps keeps exactly those. */
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Vaikunth_Documents_AppKind'
           AND parent_object_id = OBJECT_ID(N'dbo.Vaikunth_Documents') AND definition NOT LIKE N'%4%')
BEGIN
    BEGIN TRAN;
    UPDATE dbo.Vaikunth_Plans   SET AppsEnabled = 31 WHERE AppsEnabled = 7;
    UPDATE dbo.Vaikunth_Tenants SET AppsEnabled = 31 WHERE AppsEnabled = 7;
    ALTER TABLE dbo.Vaikunth_Documents DROP CONSTRAINT CK_Vaikunth_Documents_AppKind;
    ALTER TABLE dbo.Vaikunth_Documents ADD CONSTRAINT CK_Vaikunth_Documents_AppKind CHECK (AppKind IN (1, 2, 3, 4, 5));
    IF EXISTS (SELECT 1 FROM sys.default_constraints WHERE name = N'DF_Vaikunth_Plans_Apps')
        ALTER TABLE dbo.Vaikunth_Plans DROP CONSTRAINT DF_Vaikunth_Plans_Apps;
    ALTER TABLE dbo.Vaikunth_Plans ADD CONSTRAINT DF_Vaikunth_Plans_Apps DEFAULT (31) FOR AppsEnabled;
    IF EXISTS (SELECT 1 FROM sys.default_constraints WHERE name = N'DF_Vaikunth_Tenants_Apps')
        ALTER TABLE dbo.Vaikunth_Tenants DROP CONSTRAINT DF_Vaikunth_Tenants_Apps;
    ALTER TABLE dbo.Vaikunth_Tenants ADD CONSTRAINT DF_Vaikunth_Tenants_Apps DEFAULT (31) FOR AppsEnabled;
    COMMIT;
    PRINT N'Vaikunth Desk: Shashwat Reader and Dhruva Planner added to plans and clients that had every app.';
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Vaikunth_Documents') AND name LIKE N'IX[_]%[_]Documents[_]Owner')
    CREATE INDEX IX_Vaikunth_Documents_Owner ON dbo.Vaikunth_Documents(TenantId, CreatedBy, UpdatedUtc DESC) WHERE IsDeleted = 0;
GO

/* Sharing inside the same client: who else may open or edit a file. CanEdit 0 = view only. */
IF OBJECT_ID(N'dbo.Vaikunth_DocumentShares', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_DocumentShares
(
    DocumentId      UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Vaikunth_Shares_Doc REFERENCES dbo.Vaikunth_Documents(DocumentId) ON DELETE CASCADE,
    UserId          UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Vaikunth_Shares_User REFERENCES dbo.Vaikunth_Users(UserId),
    CanEdit         BIT              NOT NULL CONSTRAINT DF_Vaikunth_Shares_CanEdit DEFAULT (0),
    SharedUtc       DATETIME2(3)     NOT NULL CONSTRAINT DF_Vaikunth_Shares_Shared DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Vaikunth_DocumentShares PRIMARY KEY (DocumentId, UserId)
);
GO

/* Stars are per person. */
IF OBJECT_ID(N'dbo.Vaikunth_DocumentStars', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_DocumentStars
(
    DocumentId      UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Vaikunth_Stars_Doc REFERENCES dbo.Vaikunth_Documents(DocumentId) ON DELETE CASCADE,
    UserId          UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Vaikunth_Stars_User REFERENCES dbo.Vaikunth_Users(UserId),
    CONSTRAINT PK_Vaikunth_DocumentStars PRIMARY KEY (DocumentId, UserId)
);
GO

/* ========================= 3. newer columns ========================= */
/* Invites and password links (added after the first version). */
/* A client's own price for one license a month; NULL = its plan's price. */
IF COL_LENGTH(N'dbo.Vaikunth_Tenants', N'PricePerUserOverride') IS NULL
    ALTER TABLE dbo.Vaikunth_Tenants ADD PricePerUserOverride DECIMAL(10, 2) NULL;
GO
IF COL_LENGTH(N'dbo.Vaikunth_Users', N'InvitedBy') IS NULL
    ALTER TABLE dbo.Vaikunth_Users ADD InvitedBy UNIQUEIDENTIFIER NULL;
IF COL_LENGTH(N'dbo.Vaikunth_Users', N'PasswordSetUtc') IS NULL
    ALTER TABLE dbo.Vaikunth_Users ADD PasswordSetUtc DATETIME2(3) NULL;
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.Vaikunth_Users') AND name = N'PasswordHash' AND is_nullable = 0)
    ALTER TABLE dbo.Vaikunth_Users ALTER COLUMN PasswordHash NVARCHAR(400) NULL;
/* Profile photos. */
IF COL_LENGTH(N'dbo.Vaikunth_Users', N'Photo') IS NULL
    ALTER TABLE dbo.Vaikunth_Users ADD Photo VARBINARY(MAX) NULL, PhotoType NVARCHAR(50) NULL, PhotoUpdatedUtc DATETIME2(3) NULL;
/* People details the client admin fills in: department, job title, joining date. */
IF COL_LENGTH(N'dbo.Vaikunth_Users', N'Department') IS NULL
    ALTER TABLE dbo.Vaikunth_Users ADD Department NVARCHAR(80) NULL, JobTitle NVARCHAR(80) NULL, JoiningDate DATE NULL;
/* Files on the server: where each file is, and who deleted it. */
IF COL_LENGTH(N'dbo.Vaikunth_Documents', N'StoragePath') IS NULL
    ALTER TABLE dbo.Vaikunth_Documents ADD StoragePath NVARCHAR(400) NOT NULL CONSTRAINT DF_Vaikunth_Documents_Path DEFAULT (N'');
IF COL_LENGTH(N'dbo.Vaikunth_Documents', N'DeletedBy') IS NULL
    ALTER TABLE dbo.Vaikunth_Documents ADD DeletedBy UNIQUEIDENTIFIER NULL, DeletedUtc DATETIME2(3) NULL;
GO

/* File content that is still inside the database moves out: copied to Vaikunth_DocumentsToMove, column dropped.
   Each app writes those files to its storage folder when it starts, then the table is removed. */
IF COL_LENGTH(N'dbo.Vaikunth_Documents', N'Content') IS NOT NULL
BEGIN
    IF OBJECT_ID(N'dbo.Vaikunth_DocumentsToMove', N'U') IS NULL
        CREATE TABLE dbo.Vaikunth_DocumentsToMove (DocumentId UNIQUEIDENTIFIER NOT NULL PRIMARY KEY, Content NVARCHAR(MAX) NOT NULL);
    EXEC sys.sp_executesql N'INSERT dbo.Vaikunth_DocumentsToMove (DocumentId, Content)
        SELECT d.DocumentId, d.Content FROM dbo.Vaikunth_Documents d
        WHERE NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_DocumentsToMove m WHERE m.DocumentId = d.DocumentId);';
    DECLARE @df SYSNAME = (SELECT dc.name FROM sys.default_constraints dc
        JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
        WHERE dc.parent_object_id = OBJECT_ID(N'dbo.Vaikunth_Documents') AND c.name = N'Content');
    IF @df IS NOT NULL EXEC (N'ALTER TABLE dbo.Vaikunth_Documents DROP CONSTRAINT ' + @df);
    EXEC (N'ALTER TABLE dbo.Vaikunth_Documents DROP COLUMN Content');
END
IF OBJECT_ID(N'dbo.Vaikunth_DocumentsToMove', N'U') IS NOT NULL
    EXEC sys.sp_executesql N'IF NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_DocumentsToMove) DROP TABLE dbo.Vaikunth_DocumentsToMove;';
GO

/* ============================ 3b. billing ============================ */
/* Money: each client pays licenses × the plan's price per user, every month. A plan priced 0 is free (never billed).
   BillingFrom   = the first month the client pays for (first day of that month).
   BillingHoldUntil = the super admin let a client in again until this day, even with unpaid months.
   BillingBlocked = set by the site when a payment is more than GraceDays late (sign-in stops, like a pause). */
IF COL_LENGTH(N'dbo.Vaikunth_Tenants', N'BillingFrom') IS NULL
BEGIN
    ALTER TABLE dbo.Vaikunth_Tenants ADD BillingFrom DATE NULL, BillingHoldUntil DATE NULL,
        BillingBlocked BIT NOT NULL CONSTRAINT DF_Vaikunth_Tenants_Blocked DEFAULT (0);
    -- clients that exist before billing was added start paying from next month, so nobody is late on day one
    EXEC sys.sp_executesql N'UPDATE dbo.Vaikunth_Tenants SET BillingFrom = DATEADD(MONTH, 1, DATEFROMPARTS(YEAR(SYSUTCDATETIME()), MONTH(SYSUTCDATETIME()), 1)) WHERE BillingFrom IS NULL;';
    PRINT N'Vaikunth Desk: billing added. Existing clients pay from next month.';
END
GO

/* Each client can have its own payment rules; NULL = the default rules (Vaikunth_BillingSettings). */
IF COL_LENGTH(N'dbo.Vaikunth_Tenants', N'DueDay') IS NULL
    ALTER TABLE dbo.Vaikunth_Tenants ADD DueDay TINYINT NULL, GraceDays SMALLINT NULL, AutoBlock BIT NULL;
GO
IF OBJECT_ID(N'dbo.CK_Vaikunth_Tenants_Rules', N'C') IS NULL
    ALTER TABLE dbo.Vaikunth_Tenants ADD CONSTRAINT CK_Vaikunth_Tenants_Rules
        CHECK ((DueDay IS NULL OR DueDay BETWEEN 1 AND 28) AND (GraceDays IS NULL OR GraceDays BETWEEN 0 AND 365));
GO

/* The super admin's billing rules: one row. DueDay = payment due on this day of every month (1 to 28).
   GraceDays = how many days after the due day an unpaid client keeps working (with a warning) before it is blocked. */
IF OBJECT_ID(N'dbo.Vaikunth_BillingSettings', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_BillingSettings
(
    Id          TINYINT      NOT NULL CONSTRAINT PK_Vaikunth_BillingSettings PRIMARY KEY CONSTRAINT CK_Vaikunth_BillingSettings_One CHECK (Id = 1),
    DueDay      TINYINT      NOT NULL CONSTRAINT DF_Vaikunth_BillingSettings_Due DEFAULT (10) CONSTRAINT CK_Vaikunth_BillingSettings_Due CHECK (DueDay BETWEEN 1 AND 28),
    GraceDays   INT          NOT NULL CONSTRAINT DF_Vaikunth_BillingSettings_Grace DEFAULT (30) CONSTRAINT CK_Vaikunth_BillingSettings_Grace CHECK (GraceDays BETWEEN 0 AND 365),
    AutoBlock   BIT          NOT NULL CONSTRAINT DF_Vaikunth_BillingSettings_Block DEFAULT (1),
    UpdatedUtc  DATETIME2(3) NOT NULL CONSTRAINT DF_Vaikunth_BillingSettings_Updated DEFAULT (SYSUTCDATETIME())
);
GO
IF NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_BillingSettings)
    INSERT dbo.Vaikunth_BillingSettings (Id, DueDay, GraceDays, AutoBlock) VALUES (1, 10, 30, 1);
GO

/* Money received: one row per payment. Period = the month it pays for (first day of the month).
   BillAmount = what that month cost when the payment was recorded (licenses × price), so a later price change
   doesn't turn an old, fully paid month into a part-paid one. */
IF OBJECT_ID(N'dbo.Vaikunth_Payments', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_Payments
(
    PaymentId   UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Vaikunth_Payments PRIMARY KEY,
    TenantId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Vaikunth_Payments_Tenants REFERENCES dbo.Vaikunth_Tenants(TenantId) ON DELETE CASCADE,
    Period      DATE             NOT NULL,
    Amount      DECIMAL(12, 2)   NOT NULL CONSTRAINT CK_Vaikunth_Payments_Amount CHECK (Amount > 0),
    BillAmount  DECIMAL(12, 2)   NOT NULL,
    PaidOn      DATE             NOT NULL,
    Method      NVARCHAR(30)     NOT NULL,          -- Bank transfer | UPI | Cheque | Cash | Card
    Reference   NVARCHAR(100)    NULL,              -- UTR, cheque number ...
    Note        NVARCHAR(500)    NULL,
    RecordedBy  UNIQUEIDENTIFIER NULL,
    RecordedUtc DATETIME2(3)     NOT NULL CONSTRAINT DF_Vaikunth_Payments_Recorded DEFAULT (SYSUTCDATETIME())
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Vaikunth_Payments_Tenant')
    CREATE INDEX IX_Vaikunth_Payments_Tenant ON dbo.Vaikunth_Payments(TenantId, Period);
GO

/* Upgrade to seven apps (Vaijayanti Days = 6 / flag 32, Sudarshana Inbox = 7 / flag 64). Runs once, while the
   default is still 31: plans and clients that had all five apps get the two new ones too (127), and the defaults
   become 127. A plan or client that had only some apps keeps exactly those. */
IF EXISTS (SELECT 1 FROM sys.default_constraints WHERE name = N'DF_Vaikunth_Plans_Apps' AND definition NOT LIKE N'%127%' AND definition NOT LIKE N'%255%')
BEGIN
    BEGIN TRAN;
    UPDATE dbo.Vaikunth_Plans   SET AppsEnabled = 127 WHERE AppsEnabled = 31;
    UPDATE dbo.Vaikunth_Tenants SET AppsEnabled = 127 WHERE AppsEnabled = 31;
    ALTER TABLE dbo.Vaikunth_Plans DROP CONSTRAINT DF_Vaikunth_Plans_Apps;
    ALTER TABLE dbo.Vaikunth_Plans ADD CONSTRAINT DF_Vaikunth_Plans_Apps DEFAULT (127) FOR AppsEnabled;
    IF EXISTS (SELECT 1 FROM sys.default_constraints WHERE name = N'DF_Vaikunth_Tenants_Apps')
        ALTER TABLE dbo.Vaikunth_Tenants DROP CONSTRAINT DF_Vaikunth_Tenants_Apps;
    ALTER TABLE dbo.Vaikunth_Tenants ADD CONSTRAINT DF_Vaikunth_Tenants_Apps DEFAULT (127) FOR AppsEnabled;
    COMMIT;
    PRINT N'Vaikunth Desk: Vaijayanti Days and Sudarshana Inbox added to plans and clients that had every app.';
END
GO

/* Upgrade to eight apps (Ananta Canvas = 8 / flag 128). Runs once, while the AppKind check does not allow 8 yet: plans and
   clients that had all seven apps get Ananta Canvas too (255), and the defaults become 255. Others keep exactly what they had. */
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Vaikunth_Documents_AppKind'
           AND parent_object_id = OBJECT_ID(N'dbo.Vaikunth_Documents') AND definition NOT LIKE N'%8%')
BEGIN
    BEGIN TRAN;
    UPDATE dbo.Vaikunth_Plans   SET AppsEnabled = 255 WHERE AppsEnabled = 127;
    UPDATE dbo.Vaikunth_Tenants SET AppsEnabled = 255 WHERE AppsEnabled = 127;
    ALTER TABLE dbo.Vaikunth_Documents DROP CONSTRAINT CK_Vaikunth_Documents_AppKind;
    ALTER TABLE dbo.Vaikunth_Documents ADD CONSTRAINT CK_Vaikunth_Documents_AppKind CHECK (AppKind IN (1, 2, 3, 4, 5, 8));
    IF EXISTS (SELECT 1 FROM sys.default_constraints WHERE name = N'DF_Vaikunth_Plans_Apps')
        ALTER TABLE dbo.Vaikunth_Plans DROP CONSTRAINT DF_Vaikunth_Plans_Apps;
    ALTER TABLE dbo.Vaikunth_Plans ADD CONSTRAINT DF_Vaikunth_Plans_Apps DEFAULT (255) FOR AppsEnabled;
    IF EXISTS (SELECT 1 FROM sys.default_constraints WHERE name = N'DF_Vaikunth_Tenants_Apps')
        ALTER TABLE dbo.Vaikunth_Tenants DROP CONSTRAINT DF_Vaikunth_Tenants_Apps;
    ALTER TABLE dbo.Vaikunth_Tenants ADD CONSTRAINT DF_Vaikunth_Tenants_Apps DEFAULT (255) FOR AppsEnabled;
    COMMIT;
    PRINT N'Vaikunth Desk: Ananta Canvas added to plans and clients that had every app.';
END
GO

/* Vaijayanti Days: events. Times are UTC; an all-day event runs from midnight of its first day to midnight after its last. */
IF OBJECT_ID(N'dbo.Vaikunth_Events', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_Events
(
    EventId     UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Vaikunth_Events PRIMARY KEY,
    TenantId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Vaikunth_Events_Tenants REFERENCES dbo.Vaikunth_Tenants(TenantId) ON DELETE CASCADE,
    OwnerId     UNIQUEIDENTIFIER NOT NULL,
    Title       NVARCHAR(200)    NOT NULL,
    StartUtc    DATETIME2(0)     NOT NULL,
    EndUtc      DATETIME2(0)     NOT NULL,
    AllDay      BIT              NOT NULL CONSTRAINT DF_Vaikunth_Events_AllDay DEFAULT (0),
    Location    NVARCHAR(200)    NULL,
    Notes       NVARCHAR(4000)   NULL,
    Color       VARCHAR(20)      NOT NULL CONSTRAINT DF_Vaikunth_Events_Color DEFAULT ('indigo'),
    CreatedUtc  DATETIME2(3)     NOT NULL CONSTRAINT DF_Vaikunth_Events_Created DEFAULT (SYSUTCDATETIME()),
    UpdatedUtc  DATETIME2(3)     NOT NULL CONSTRAINT DF_Vaikunth_Events_Updated DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT CK_Vaikunth_Events_Times CHECK (EndUtc >= StartUtc)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Vaikunth_Events_Tenant')
    CREATE INDEX IX_Vaikunth_Events_Tenant ON dbo.Vaikunth_Events(TenantId, StartUtc, EndUtc);
GO
/* Who is invited, and what they answered: 0 not yet, 1 yes, 2 no, 3 maybe. */
IF OBJECT_ID(N'dbo.Vaikunth_EventPeople', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_EventPeople
(
    EventId     UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Vaikunth_EventPeople_Events REFERENCES dbo.Vaikunth_Events(EventId) ON DELETE CASCADE,
    UserId      UNIQUEIDENTIFIER NOT NULL,
    Response    TINYINT          NOT NULL CONSTRAINT DF_Vaikunth_EventPeople_Response DEFAULT (0),
    CONSTRAINT PK_Vaikunth_EventPeople PRIMARY KEY (EventId, UserId)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Vaikunth_EventPeople_User')
    CREATE INDEX IX_Vaikunth_EventPeople_User ON dbo.Vaikunth_EventPeople(UserId);
GO

/* Sudarshana Inbox: one row per message, and one row per person who has it (in which folder, read, starred).
   Folder: 1 Inbox, 2 Sent, 3 Drafts, 4 Trash. SentUtc NULL = a draft. */
IF OBJECT_ID(N'dbo.Vaikunth_Mail', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_Mail
(
    MessageId   UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Vaikunth_Mail PRIMARY KEY,
    TenantId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Vaikunth_Mail_Tenants REFERENCES dbo.Vaikunth_Tenants(TenantId) ON DELETE CASCADE,
    FromUserId  UNIQUEIDENTIFIER NOT NULL,
    ToText      NVARCHAR(2000)   NOT NULL CONSTRAINT DF_Vaikunth_Mail_To DEFAULT (N''),
    CcText      NVARCHAR(2000)   NOT NULL CONSTRAINT DF_Vaikunth_Mail_Cc DEFAULT (N''),
    Subject     NVARCHAR(300)    NOT NULL CONSTRAINT DF_Vaikunth_Mail_Subject DEFAULT (N''),
    BodyHtml    NVARCHAR(MAX)    NOT NULL CONSTRAINT DF_Vaikunth_Mail_Body DEFAULT (N''),
    Preview     NVARCHAR(300)    NOT NULL CONSTRAINT DF_Vaikunth_Mail_Preview DEFAULT (N''),
    SentUtc     DATETIME2(3)     NULL,
    UpdatedUtc  DATETIME2(3)     NOT NULL CONSTRAINT DF_Vaikunth_Mail_Updated DEFAULT (SYSUTCDATETIME())
);
GO
IF OBJECT_ID(N'dbo.Vaikunth_MailBox', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_MailBox
(
    MessageId   UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Vaikunth_MailBox_Mail REFERENCES dbo.Vaikunth_Mail(MessageId) ON DELETE CASCADE,
    UserId      UNIQUEIDENTIFIER NOT NULL,
    Folder      TINYINT          NOT NULL CONSTRAINT CK_Vaikunth_MailBox_Folder CHECK (Folder IN (1, 2, 3, 4)),
    IsRead      BIT              NOT NULL CONSTRAINT DF_Vaikunth_MailBox_Read DEFAULT (0),
    IsStarred   BIT              NOT NULL CONSTRAINT DF_Vaikunth_MailBox_Star DEFAULT (0),
    CONSTRAINT PK_Vaikunth_MailBox PRIMARY KEY (MessageId, UserId)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Vaikunth_MailBox_User')
    CREATE INDEX IX_Vaikunth_MailBox_User ON dbo.Vaikunth_MailBox(UserId, Folder) INCLUDE (IsRead, IsStarred);
GO

/* ===================== 4. remove old vk_ procedures ================== */
DECLARE @drop NVARCHAR(MAX) = N'';
SELECT @drop += N'DROP PROCEDURE dbo.' + QUOTENAME(name) + N';' + CHAR(10)
FROM sys.procedures WHERE name LIKE N'vk[_]%' AND schema_id = SCHEMA_ID(N'dbo');
IF LEN(@drop) > 0 EXEC sys.sp_executesql @drop;
GO

/* ======================== 5. stored procedures ======================= */
/* Every database call from Vaikunth.ServiceLibrary goes through one of these. */
/* =============================== setup =============================== */
/* 1 when nobody exists yet, so /setup may create the super admin. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Setup_IsNeeded
AS
BEGIN
    SET NOCOUNT ON;
    SELECT CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.Vaikunth_Users WHERE Role = N'SuperAdmin') THEN 0 ELSE 1 END AS BIT) AS Needed;
END
GO

/* =============================== users =============================== */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_GetForLogin @Email NVARCHAR(200)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT u.UserId, u.TenantId, t.Name AS TenantName, u.DisplayName, u.Email, u.Role, u.AvatarTone, u.CreatedUtc,
           ISNULL(u.PasswordHash, N'') AS PasswordHash, u.IsActive,
           CAST(CASE WHEN ISNULL(t.IsActive, 1) = 1 AND ISNULL(t.BillingBlocked, 0) = 0 THEN 1 ELSE 0 END AS BIT) AS TenantActive,
           CAST(ISNULL(t.AppsEnabled, 255) AS TINYINT) AS AppsEnabled,
           CAST(ISNULL(t.BillingBlocked, 0) AS BIT) AS TenantBillingBlocked
    FROM dbo.Vaikunth_Users u
    LEFT JOIN dbo.Vaikunth_Tenants t ON t.TenantId = u.TenantId
    WHERE u.Email = LOWER(@Email);
END
GO

CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_Get @UserId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    SELECT u.UserId, u.TenantId, t.Name AS TenantName, u.DisplayName, u.Email, u.Role, u.AvatarTone, u.CreatedUtc,
           CAST(ISNULL(t.AppsEnabled, 255) AS TINYINT) AS AppsEnabled
    FROM dbo.Vaikunth_Users u LEFT JOIN dbo.Vaikunth_Tenants t ON t.TenantId = u.TenantId
    WHERE u.UserId = @UserId;
END
GO

CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_TouchLogin @UserId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Vaikunth_Users SET LastLoginUtc = SYSUTCDATETIME() WHERE UserId = @UserId;
END
GO

/* Everyone in one client, for the client admin's People page. Status: Invited (no password yet), Active, Off. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_ListForTenant @TenantId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    SELECT u.UserId, u.DisplayName, u.Email, u.Role, u.AvatarTone, u.IsActive, u.CreatedUtc, u.LastLoginUtc,
           CAST(CASE WHEN u.PasswordHash IS NULL THEN 1 ELSE 0 END AS BIT) AS IsInvited,
           i.DisplayName AS InvitedByName,
           CASE WHEN u.Photo IS NULL THEN NULL ELSE u.PhotoUpdatedUtc END AS PhotoUpdatedUtc,
           u.Department, u.JobTitle, u.JoiningDate
    FROM dbo.Vaikunth_Users u
    LEFT JOIN dbo.Vaikunth_Users i ON i.UserId = u.InvitedBy
    WHERE u.TenantId = @TenantId
    ORDER BY CASE u.Role WHEN N'TenantAdmin' THEN 0 ELSE 1 END, u.DisplayName;
END
GO

/* ---------- My account: a person changes their own name, email and password ---------- */
/* Result 1 = saved, 0 = the email belongs to someone else. @PasswordHash NULL keeps the password.
   A new password also cancels any open password links. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_UpdateAccount
    @UserId UNIQUEIDENTIFIER, @DisplayName NVARCHAR(120), @Email NVARCHAR(200), @PasswordHash NVARCHAR(400) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    SET @Email = LOWER(LTRIM(RTRIM(@Email)));
    IF EXISTS (SELECT 1 FROM dbo.Vaikunth_Users WHERE Email = @Email AND UserId <> @UserId) BEGIN SELECT 0 AS Result; RETURN; END
    BEGIN TRAN;
        UPDATE dbo.Vaikunth_Users
        SET DisplayName = @DisplayName, Email = @Email,
            PasswordHash = ISNULL(@PasswordHash, PasswordHash),
            PasswordSetUtc = CASE WHEN @PasswordHash IS NULL THEN PasswordSetUtc ELSE SYSUTCDATETIME() END
        WHERE UserId = @UserId;
        IF @@ROWCOUNT = 0 BEGIN ROLLBACK; SELECT -1 AS Result; RETURN; END
        IF @PasswordHash IS NOT NULL
            UPDATE dbo.Vaikunth_PasswordLinks SET UsedUtc = SYSUTCDATETIME() WHERE UserId = @UserId AND UsedUtc IS NULL;
    COMMIT;
    SELECT 1 AS Result;
END
GO

/* ---------- profile photos (kept in the database with the person) ---------- */
/* A person's photo, only for people of the same client (or the super admin). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_GetPhoto @UserId UNIQUEIDENTIFIER, @ViewerTenantId UNIQUEIDENTIFIER = NULL, @ViewerIsSuperAdmin BIT = 0
AS
BEGIN
    SET NOCOUNT ON;
    SELECT u.Photo, u.PhotoType, u.PhotoUpdatedUtc
    FROM dbo.Vaikunth_Users u
    WHERE u.UserId = @UserId AND u.Photo IS NOT NULL
      AND (@ViewerIsSuperAdmin = 1 OR u.TenantId = @ViewerTenantId OR (u.TenantId IS NULL AND @ViewerTenantId IS NULL));
END
GO

/* When the photo last changed; nothing / NULL = no photo. Read at sign-in. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_GetPhotoVersion @UserId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    SELECT CASE WHEN Photo IS NULL THEN NULL ELSE PhotoUpdatedUtc END AS PhotoUpdatedUtc FROM dbo.Vaikunth_Users WHERE UserId = @UserId;
END
GO

/* Saves the photo; @Photo NULL removes it. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_SetPhoto @UserId UNIQUEIDENTIFIER, @Photo VARBINARY(MAX) = NULL, @PhotoType NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Vaikunth_Users
    SET Photo = @Photo, PhotoType = CASE WHEN @Photo IS NULL THEN NULL ELSE @PhotoType END,
        PhotoUpdatedUtc = CASE WHEN @Photo IS NULL THEN NULL ELSE SYSUTCDATETIME() END
    WHERE UserId = @UserId;
    SELECT PhotoUpdatedUtc FROM dbo.Vaikunth_Users WHERE UserId = @UserId;
END
GO

/* For "Forgot password?": the person behind an email, if any. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_GetByEmail @Email NVARCHAR(200)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT u.UserId, u.TenantId, t.Name AS TenantName, u.DisplayName, u.Email, u.Role, u.IsActive,
           CAST(CASE WHEN ISNULL(t.IsActive, 1) = 1 AND ISNULL(t.BillingBlocked, 0) = 0 THEN 1 ELSE 0 END AS BIT) AS TenantActive,
           CAST(CASE WHEN u.PasswordHash IS NULL THEN 1 ELSE 0 END AS BIT) AS IsInvited
    FROM dbo.Vaikunth_Users u LEFT JOIN dbo.Vaikunth_Tenants t ON t.TenantId = u.TenantId
    WHERE u.Email = LOWER(@Email);
END
GO

/* A client admin adds a person with no password; they get an emailed link to set one.
   Result: 1 added · 0 email already used · -1 the client has reached its user limit. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_Invite
    @UserId UNIQUEIDENTIFIER, @TenantId UNIQUEIDENTIFIER, @DisplayName NVARCHAR(120), @Email NVARCHAR(200),
    @Role NVARCHAR(20), @AvatarTone TINYINT, @InvitedBy UNIQUEIDENTIFIER,
    @Department NVARCHAR(80) = NULL, @JobTitle NVARCHAR(80) = NULL, @JoiningDate DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET @Email = LOWER(@Email);
    IF EXISTS (SELECT 1 FROM dbo.Vaikunth_Users WHERE Email = @Email) BEGIN SELECT 0 AS Result; RETURN; END
    IF (SELECT COUNT(*) FROM dbo.Vaikunth_Users WHERE TenantId = @TenantId AND IsActive = 1) >=
       (SELECT ISNULL(t.MaxUsersOverride, p.MaxUsers) FROM dbo.Vaikunth_Tenants t JOIN dbo.Vaikunth_Plans p ON p.PlanId = t.PlanId WHERE t.TenantId = @TenantId)
    BEGIN SELECT -1 AS Result; RETURN; END
    INSERT dbo.Vaikunth_Users (UserId, TenantId, DisplayName, Email, PasswordHash, Role, AvatarTone, InvitedBy, Department, JobTitle, JoiningDate)
    VALUES (@UserId, @TenantId, @DisplayName, @Email, NULL, CASE WHEN @Role = N'TenantAdmin' THEN N'TenantAdmin' ELSE N'Member' END, @AvatarTone, @InvitedBy,
            @Department, @JobTitle, @JoiningDate);
    SELECT 1 AS Result;
END
GO

/* The client admin corrects someone's name, department, job title or joining date. Result 1 = saved, 0 = not in this client. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_UpdateDetails
    @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @DisplayName NVARCHAR(120),
    @Department NVARCHAR(80) = NULL, @JobTitle NVARCHAR(80) = NULL, @JoiningDate DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Vaikunth_Users
    SET DisplayName = @DisplayName, Department = @Department, JobTitle = @JobTitle, JoiningDate = @JoiningDate
    WHERE UserId = @UserId AND TenantId = @TenantId;
    SELECT CASE WHEN @@ROWCOUNT = 1 THEN 1 ELSE 0 END AS Result;
END
GO

/* Only inside the admin's own client; never the super admin. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_SetActive @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @IsActive BIT
AS
BEGIN
    UPDATE dbo.Vaikunth_Users SET IsActive = @IsActive WHERE UserId = @UserId AND TenantId = @TenantId;
END
GO

CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_SetRole @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @Role NVARCHAR(20)
AS
BEGIN
    IF @Role NOT IN (N'TenantAdmin', N'Member') RETURN;
    UPDATE dbo.Vaikunth_Users SET Role = @Role WHERE UserId = @UserId AND TenantId = @TenantId;
END
GO

/* ============================ password links ============================ */
/* Result: 0 created · 5 a link was made less than @MinGapSeconds ago (stops an inbox being flooded). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_PasswordLink_Create
    @UserId UNIQUEIDENTIFIER, @TokenHash BINARY(32), @Purpose TINYINT, @ExpiresUtc DATETIME2(0), @MinGapSeconds INT = 60
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRAN;
    IF EXISTS (SELECT 1 FROM dbo.Vaikunth_PasswordLinks WITH (UPDLOCK, HOLDLOCK)
               WHERE UserId = @UserId AND CreatedUtc > DATEADD(SECOND, -@MinGapSeconds, SYSUTCDATETIME()))
    BEGIN ROLLBACK; SELECT 5 AS Result; RETURN; END
    UPDATE dbo.Vaikunth_PasswordLinks SET UsedUtc = SYSUTCDATETIME() WHERE UserId = @UserId AND UsedUtc IS NULL;
    INSERT dbo.Vaikunth_PasswordLinks (TokenHash, UserId, Purpose, ExpiresUtc) VALUES (@TokenHash, @UserId, @Purpose, @ExpiresUtc);
    DELETE dbo.Vaikunth_PasswordLinks WHERE ExpiresUtc < DATEADD(DAY, -30, SYSUTCDATETIME());
    COMMIT;
    SELECT 0 AS Result;
END
GO

CREATE OR ALTER PROCEDURE dbo.Vaikunth_PasswordLink_Get @TokenHash BINARY(32)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT l.Purpose, l.ExpiresUtc, l.UsedUtc, u.DisplayName, u.Email, u.IsActive,
           t.Name AS TenantName, CAST(CASE WHEN ISNULL(t.IsActive, 1) = 1 AND ISNULL(t.BillingBlocked, 0) = 0 THEN 1 ELSE 0 END AS BIT) AS TenantActive
    FROM dbo.Vaikunth_PasswordLinks l
    JOIN dbo.Vaikunth_Users u ON u.UserId = l.UserId
    LEFT JOIN dbo.Vaikunth_Tenants t ON t.TenantId = u.TenantId
    WHERE l.TokenHash = @TokenHash;
END
GO

/* Sets the password from a link. Result: 0 done · 1 link not valid (wrong, used or expired) · 2 account or client switched off. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_PasswordLink_Use @TokenHash BINARY(32), @PasswordHash NVARCHAR(400)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @UserId UNIQUEIDENTIFIER, @Active BIT, @TenantActive BIT;
    BEGIN TRAN;
    SELECT @UserId = u.UserId, @Active = u.IsActive, @TenantActive = CAST(CASE WHEN ISNULL(t.IsActive, 1) = 1 AND ISNULL(t.BillingBlocked, 0) = 0 THEN 1 ELSE 0 END AS BIT)
    FROM dbo.Vaikunth_PasswordLinks l WITH (UPDLOCK)
    JOIN dbo.Vaikunth_Users u ON u.UserId = l.UserId
    LEFT JOIN dbo.Vaikunth_Tenants t ON t.TenantId = u.TenantId
    WHERE l.TokenHash = @TokenHash AND l.UsedUtc IS NULL AND l.ExpiresUtc > SYSUTCDATETIME();
    IF @UserId IS NULL BEGIN ROLLBACK; SELECT 1 AS Result; RETURN; END
    IF @Active = 0 OR @TenantActive = 0 BEGIN ROLLBACK; SELECT 2 AS Result; RETURN; END
    UPDATE dbo.Vaikunth_Users SET PasswordHash = @PasswordHash, PasswordSetUtc = SYSUTCDATETIME() WHERE UserId = @UserId;
    UPDATE dbo.Vaikunth_PasswordLinks SET UsedUtc = SYSUTCDATETIME() WHERE UserId = @UserId AND UsedUtc IS NULL;
    COMMIT;
    SELECT 0 AS Result, @UserId AS UserId;
END
GO

/* Result: 1 created · 0 email already used · -1 the client has reached its user limit · -2 super admin already exists. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_User_Create
    @UserId UNIQUEIDENTIFIER, @TenantId UNIQUEIDENTIFIER = NULL, @DisplayName NVARCHAR(120), @Email NVARCHAR(200),
    @PasswordHash NVARCHAR(400), @Role NVARCHAR(20), @AvatarTone TINYINT
AS
BEGIN
    SET NOCOUNT ON;
    SET @Email = LOWER(@Email);
    IF EXISTS (SELECT 1 FROM dbo.Vaikunth_Users WHERE Email = @Email) BEGIN SELECT 0 AS Result; RETURN; END
    IF @Role = N'SuperAdmin' AND EXISTS (SELECT 1 FROM dbo.Vaikunth_Users WHERE Role = N'SuperAdmin') BEGIN SELECT -2 AS Result; RETURN; END
    IF @TenantId IS NOT NULL AND
       (SELECT COUNT(*) FROM dbo.Vaikunth_Users WHERE TenantId = @TenantId AND IsActive = 1) >=
       (SELECT ISNULL(t.MaxUsersOverride, p.MaxUsers) FROM dbo.Vaikunth_Tenants t JOIN dbo.Vaikunth_Plans p ON p.PlanId = t.PlanId WHERE t.TenantId = @TenantId)
    BEGIN SELECT -1 AS Result; RETURN; END

    INSERT dbo.Vaikunth_Users (UserId, TenantId, DisplayName, Email, PasswordHash, Role, AvatarTone)
    VALUES (@UserId, @TenantId, @DisplayName, @Email, @PasswordHash, @Role, @AvatarTone);
    SELECT 1 AS Result;
END
GO

/* =============================== plans and clients (super admin) =============================== */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Plan_List
AS
BEGIN
    SET NOCOUNT ON;
    SELECT PlanId, Name, MaxUsers, StorageQuotaMb, AppsEnabled, PricePerUser FROM dbo.Vaikunth_Plans ORDER BY MaxUsers;
END
GO

/* Every client with its limits (overrides applied), usage and file counts. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Tenant_List
AS
BEGIN
    SET NOCOUNT ON;
    SELECT t.TenantId, t.Name, t.Slug, t.PlanId, p.Name AS PlanName, t.IsActive, t.CreatedUtc,
           ISNULL(t.MaxUsersOverride, p.MaxUsers) AS MaxUsers,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Users u WHERE u.TenantId = t.TenantId AND u.IsActive = 1) AS ActiveUsers,
           CAST(ISNULL(t.StorageQuotaMbOverride, p.StorageQuotaMb) AS BIGINT) * 1048576 AS StorageQuotaBytes,
           t.StorageUsedBytes, t.AppsEnabled, t.StorageQuotaMbOverride,
           ISNULL(t.PricePerUserOverride, p.PricePerUser) AS PricePerUser, t.PricePerUserOverride, t.BillingFrom, t.BillingHoldUntil, t.BillingBlocked, t.DueDay, t.GraceDays, t.AutoBlock,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Documents d WHERE d.TenantId = t.TenantId AND d.IsDeleted = 0 AND d.AppKind = 1) AS Documents,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Documents d WHERE d.TenantId = t.TenantId AND d.IsDeleted = 0 AND d.AppKind = 2) AS Workbooks,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Documents d WHERE d.TenantId = t.TenantId AND d.IsDeleted = 0 AND d.AppKind = 3) AS Decks,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Documents d WHERE d.TenantId = t.TenantId AND d.IsDeleted = 0 AND d.AppKind = 4) AS Pdfs,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Documents d WHERE d.TenantId = t.TenantId AND d.IsDeleted = 0 AND d.AppKind = 5) AS Projects,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Documents d WHERE d.TenantId = t.TenantId AND d.IsDeleted = 0 AND d.AppKind = 8) AS Diagrams,
           a.Email AS AdminEmail, a.UserId AS AdminUserId, a.DisplayName AS AdminName,
           CAST(CASE WHEN a.UserId IS NOT NULL AND a.PasswordHash IS NULL THEN 1 ELSE 0 END AS BIT) AS AdminPending
    FROM dbo.Vaikunth_Tenants t
    JOIN dbo.Vaikunth_Plans p ON p.PlanId = t.PlanId
    OUTER APPLY (SELECT TOP 1 u.UserId, u.Email, u.PasswordHash, u.DisplayName FROM dbo.Vaikunth_Users u
                 WHERE u.TenantId = t.TenantId AND u.Role = N'TenantAdmin' ORDER BY u.CreatedUtc) a
    ORDER BY t.Name;
END
GO

CREATE OR ALTER PROCEDURE dbo.Vaikunth_Suite_Stats
AS
BEGIN
    SET NOCOUNT ON;
    SELECT (SELECT COUNT(*) FROM dbo.Vaikunth_Tenants) AS Clients,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Tenants WHERE IsActive = 1) AS ActiveClients,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Users WHERE TenantId IS NOT NULL AND IsActive = 1) AS Users,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Documents WHERE IsDeleted = 0 AND AppKind = 1) AS Documents,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Documents WHERE IsDeleted = 0 AND AppKind = 2) AS Workbooks,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Documents WHERE IsDeleted = 0 AND AppKind = 3) AS Decks,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Documents WHERE IsDeleted = 0 AND AppKind = 4) AS Pdfs,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Documents WHERE IsDeleted = 0 AND AppKind = 5) AS Projects,
           (SELECT COUNT(*) FROM dbo.Vaikunth_Documents WHERE IsDeleted = 0 AND AppKind = 8) AS Diagrams,
           (SELECT ISNULL(SUM(StorageUsedBytes), 0) FROM dbo.Vaikunth_Tenants) AS StorageUsedBytes;
END
GO

/* Creates the client and its first admin together (the admin has no password yet when @AdminPasswordHash is NULL). Result: 1 ok · 0 slug taken · -1 admin email taken. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Tenant_Create
    @TenantId UNIQUEIDENTIFIER, @Name NVARCHAR(120), @Slug NVARCHAR(40), @PlanId INT, @AppsEnabled TINYINT,
    @AdminUserId UNIQUEIDENTIFIER, @AdminName NVARCHAR(120), @AdminEmail NVARCHAR(200),
    @AdminPasswordHash NVARCHAR(400) = NULL,   -- NULL = the admin sets their own password from the welcome email
    @AdminTone TINYINT,
    @MaxUsersOverride INT = NULL,              -- licenses: how many people this client may have. NULL = the plan's number
    @BillingFrom DATE = NULL                   -- first month the client pays for. NULL = next month
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    SET @Slug = LOWER(@Slug); SET @AdminEmail = LOWER(@AdminEmail);
    IF EXISTS (SELECT 1 FROM dbo.Vaikunth_Tenants WHERE Slug = @Slug) BEGIN SELECT 0 AS Result; RETURN; END
    IF EXISTS (SELECT 1 FROM dbo.Vaikunth_Users WHERE Email = @AdminEmail) BEGIN SELECT -1 AS Result; RETURN; END

    BEGIN TRAN;
        INSERT dbo.Vaikunth_Tenants (TenantId, Name, Slug, PlanId, AppsEnabled, MaxUsersOverride, BillingFrom)
        VALUES (@TenantId, @Name, @Slug, @PlanId, @AppsEnabled, @MaxUsersOverride,
                ISNULL(@BillingFrom, DATEADD(MONTH, 1, DATEFROMPARTS(YEAR(SYSUTCDATETIME()), MONTH(SYSUTCDATETIME()), 1))));
        INSERT dbo.Vaikunth_Users (UserId, TenantId, DisplayName, Email, PasswordHash, Role, AvatarTone)
        VALUES (@AdminUserId, @TenantId, @AdminName, @AdminEmail, @AdminPasswordHash, N'TenantAdmin', @AdminTone);
    COMMIT;
    SELECT 1 AS Result;
END
GO

/* Corrects the client admin's name and email (super admin, Edit client).
   Result 1 = saved, 2 = saved and the email changed, 0 = someone else uses that email, -1 = the client has no admin.
   When the email changes, links sent to the old address stop working (they are removed). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Tenant_UpdateAdmin
    @TenantId UNIQUEIDENTIFIER, @Name NVARCHAR(120), @Email NVARCHAR(200)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    SET @Email = LOWER(LTRIM(RTRIM(@Email)));
    DECLARE @UserId UNIQUEIDENTIFIER, @Old NVARCHAR(200);
    SELECT TOP 1 @UserId = UserId, @Old = Email FROM dbo.Vaikunth_Users
    WHERE TenantId = @TenantId AND Role = N'TenantAdmin' ORDER BY CreatedUtc;
    IF @UserId IS NULL BEGIN SELECT -1 AS Result; RETURN; END
    IF EXISTS (SELECT 1 FROM dbo.Vaikunth_Users WHERE Email = @Email AND UserId <> @UserId) BEGIN SELECT 0 AS Result; RETURN; END
    BEGIN TRAN;
        UPDATE dbo.Vaikunth_Users SET DisplayName = @Name, Email = @Email WHERE UserId = @UserId;
        IF @Old <> @Email   -- links sent to the wrong address are removed, so a new one can go out at once
            DELETE dbo.Vaikunth_PasswordLinks WHERE UserId = @UserId AND (UsedUtc IS NULL OR CreatedUtc > DATEADD(MINUTE, -2, SYSUTCDATETIME()));
    COMMIT;
    SELECT CASE WHEN @Old <> @Email THEN 2 ELSE 1 END AS Result;
END
GO

CREATE OR ALTER PROCEDURE dbo.Vaikunth_Tenant_Update
    @TenantId UNIQUEIDENTIFIER, @Name NVARCHAR(120), @PlanId INT, @AppsEnabled TINYINT,
    @MaxUsersOverride INT = NULL, @StorageQuotaMbOverride BIGINT = NULL, @IsActive BIT, @BillingFrom DATE = NULL,
    @PricePerUserOverride DECIMAL(10, 2) = NULL
AS
BEGIN
    UPDATE dbo.Vaikunth_Tenants SET PricePerUserOverride = @PricePerUserOverride WHERE TenantId = @TenantId;
    UPDATE dbo.Vaikunth_Tenants
    SET Name = @Name, PlanId = @PlanId, AppsEnabled = @AppsEnabled,
        MaxUsersOverride = @MaxUsersOverride, StorageQuotaMbOverride = @StorageQuotaMbOverride, IsActive = @IsActive,
        BillingFrom = ISNULL(@BillingFrom, BillingFrom)
    WHERE TenantId = @TenantId;
END
GO

/* Plans and limits tab: every client on the plan gets the new limits straight away (unless it has its own number). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Plan_Update
    @PlanId INT, @MaxUsers INT, @StorageQuotaMb BIGINT, @AppsEnabled TINYINT, @PricePerUser DECIMAL(10, 2), @Name NVARCHAR(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    -- Result 1 = saved, 2 = another plan has that name
    IF @Name IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.Vaikunth_Plans WHERE Name = @Name AND PlanId <> @PlanId) BEGIN SELECT 2 AS Result; RETURN; END
    UPDATE dbo.Vaikunth_Plans
    SET MaxUsers = @MaxUsers, StorageQuotaMb = @StorageQuotaMb, AppsEnabled = @AppsEnabled, PricePerUser = @PricePerUser,
        Name = ISNULL(@Name, Name)
    WHERE PlanId = @PlanId;
    SELECT 1 AS Result;
END
GO

/* New plan (Plans and limits › New plan). Result = the new PlanId, or 0 when the name is taken. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Plan_Create
    @Name NVARCHAR(50), @MaxUsers INT, @StorageQuotaMb BIGINT, @AppsEnabled TINYINT, @PricePerUser DECIMAL(10, 2)
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM dbo.Vaikunth_Plans WHERE Name = @Name) BEGIN SELECT 0 AS Result; RETURN; END
    INSERT dbo.Vaikunth_Plans (Name, MaxUsers, StorageQuotaMb, AppsEnabled, PricePerUser)
    VALUES (@Name, @MaxUsers, @StorageQuotaMb, @AppsEnabled, @PricePerUser);
    SELECT CAST(SCOPE_IDENTITY() AS INT) AS Result;
END
GO

/* Delete a plan nobody is on. Result 1 = deleted, 0 = not found, 2 = clients are on it, 3 = it is the last plan. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Plan_Delete @PlanId INT
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_Plans WHERE PlanId = @PlanId) BEGIN SELECT 0 AS Result; RETURN; END
    IF EXISTS (SELECT 1 FROM dbo.Vaikunth_Tenants WHERE PlanId = @PlanId) BEGIN SELECT 2 AS Result; RETURN; END
    IF (SELECT COUNT(*) FROM dbo.Vaikunth_Plans) <= 1 BEGIN SELECT 3 AS Result; RETURN; END
    DELETE FROM dbo.Vaikunth_Plans WHERE PlanId = @PlanId;
    SELECT 1 AS Result;
END
GO

/* Change plan (details pane): the client's licenses stay, storage goes back to the new plan's. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Tenant_SetPlan @TenantId UNIQUEIDENTIFIER, @PlanId INT
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_Plans WHERE PlanId = @PlanId) RETURN;
    UPDATE dbo.Vaikunth_Tenants SET PlanId = @PlanId, StorageQuotaMbOverride = NULL, PricePerUserOverride = NULL WHERE TenantId = @TenantId;
END
GO

/* Delete a client for good: people, password links, stars, shares and the file list. The app removes the files on disk.
   Result 1 = deleted, 0 = not found, 2 = still active (pause it first), 3 = the typed short name doesn't match. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Tenant_Delete @TenantId UNIQUEIDENTIFIER, @ConfirmSlug NVARCHAR(40)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @Slug NVARCHAR(40), @Active BIT;
    SELECT @Slug = Slug, @Active = IsActive FROM dbo.Vaikunth_Tenants WHERE TenantId = @TenantId;
    IF @Slug IS NULL BEGIN SELECT 0 AS Result; RETURN; END
    IF @Active = 1 BEGIN SELECT 2 AS Result; RETURN; END
    IF @Slug <> LOWER(LTRIM(RTRIM(@ConfirmSlug))) BEGIN SELECT 3 AS Result; RETURN; END

    BEGIN TRAN;
        DELETE s FROM dbo.Vaikunth_DocumentStars s
        WHERE s.UserId IN (SELECT UserId FROM dbo.Vaikunth_Users WHERE TenantId = @TenantId)
           OR s.DocumentId IN (SELECT DocumentId FROM dbo.Vaikunth_Documents WHERE TenantId = @TenantId);
        DELETE s FROM dbo.Vaikunth_DocumentShares s
        WHERE s.UserId IN (SELECT UserId FROM dbo.Vaikunth_Users WHERE TenantId = @TenantId)
           OR s.DocumentId IN (SELECT DocumentId FROM dbo.Vaikunth_Documents WHERE TenantId = @TenantId);
        IF OBJECT_ID(N'dbo.Vaikunth_DocumentsToMove', N'U') IS NOT NULL
            EXEC sys.sp_executesql N'DELETE FROM dbo.Vaikunth_DocumentsToMove WHERE DocumentId IN (SELECT DocumentId FROM dbo.Vaikunth_Documents WHERE TenantId = @T)', N'@T UNIQUEIDENTIFIER', @T = @TenantId;
        IF OBJECT_ID(N'dbo.Vaikunth_ComplianceSettings', N'U') IS NOT NULL
            EXEC sys.sp_executesql N'DELETE FROM dbo.Vaikunth_ComplianceSettings WHERE TenantId = @T; DELETE FROM dbo.Vaikunth_Audit WHERE TenantId = @T;', N'@T UNIQUEIDENTIFIER', @T = @TenantId;
        DELETE FROM dbo.Vaikunth_Documents WHERE TenantId = @TenantId;
        DELETE FROM dbo.Vaikunth_Users WHERE TenantId = @TenantId;      -- password links go with them (ON DELETE CASCADE)
        DELETE FROM dbo.Vaikunth_Tenants WHERE TenantId = @TenantId;
    COMMIT;
    SELECT 1 AS Result;
END
GO

/* Switching a client off stops all its people signing in (checked at login). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Tenant_SetActive @TenantId UNIQUEIDENTIFIER, @IsActive BIT
AS
BEGIN
    UPDATE dbo.Vaikunth_Tenants SET IsActive = @IsActive WHERE TenantId = @TenantId;
END
GO

/* =============================== billing (super admin) =============================== */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Billing_GetSettings
AS
BEGIN
    SET NOCOUNT ON;
    SELECT DueDay, GraceDays, AutoBlock FROM dbo.Vaikunth_BillingSettings WHERE Id = 1;
END
GO

CREATE OR ALTER PROCEDURE dbo.Vaikunth_Billing_SaveSettings @DueDay TINYINT, @GraceDays INT, @AutoBlock BIT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Vaikunth_BillingSettings SET DueDay = @DueDay, GraceDays = @GraceDays, AutoBlock = @AutoBlock, UpdatedUtc = SYSUTCDATETIME() WHERE Id = 1;
    IF @@ROWCOUNT = 0 INSERT dbo.Vaikunth_BillingSettings (Id, DueDay, GraceDays, AutoBlock) VALUES (1, @DueDay, @GraceDays, @AutoBlock);
END
GO

/* Every payment (newest first), or one client's when @TenantId is set. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Payment_List @TenantId UNIQUEIDENTIFIER = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT p.PaymentId, p.TenantId, t.Name AS TenantName, p.Period, p.Amount, p.BillAmount, p.PaidOn, p.Method, p.Reference, p.Note,
           u.DisplayName AS RecordedByName, p.RecordedUtc
    FROM dbo.Vaikunth_Payments p
    JOIN dbo.Vaikunth_Tenants t ON t.TenantId = p.TenantId
    LEFT JOIN dbo.Vaikunth_Users u ON u.UserId = p.RecordedBy
    WHERE @TenantId IS NULL OR p.TenantId = @TenantId
    ORDER BY p.PaidOn DESC, p.RecordedUtc DESC;
END
GO

CREATE OR ALTER PROCEDURE dbo.Vaikunth_Payment_Add
    @PaymentId UNIQUEIDENTIFIER, @TenantId UNIQUEIDENTIFIER, @Period DATE, @Amount DECIMAL(12, 2), @BillAmount DECIMAL(12, 2),
    @PaidOn DATE, @Method NVARCHAR(30), @Reference NVARCHAR(100) = NULL, @Note NVARCHAR(500) = NULL, @RecordedBy UNIQUEIDENTIFIER = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_Tenants WHERE TenantId = @TenantId) BEGIN SELECT 0 AS Result; RETURN; END
    INSERT dbo.Vaikunth_Payments (PaymentId, TenantId, Period, Amount, BillAmount, PaidOn, Method, Reference, Note, RecordedBy)
    VALUES (@PaymentId, @TenantId, DATEFROMPARTS(YEAR(@Period), MONTH(@Period), 1), @Amount, @BillAmount, @PaidOn, @Method, @Reference, @Note, @RecordedBy);
    SELECT 1 AS Result;
END
GO

CREATE OR ALTER PROCEDURE dbo.Vaikunth_Payment_Delete @PaymentId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    DELETE FROM dbo.Vaikunth_Payments WHERE PaymentId = @PaymentId;
END
GO

/* Let a client in again: no block until @HoldUntil (NULL = take the hold off). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Tenant_SetHold @TenantId UNIQUEIDENTIFIER, @HoldUntil DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Vaikunth_Tenants SET BillingHoldUntil = @HoldUntil,
        BillingBlocked = CASE WHEN @HoldUntil IS NOT NULL THEN 0 ELSE BillingBlocked END
    WHERE TenantId = @TenantId;
END
GO

/* One client's own payment rules: due day, days before the block, auto-block and the first month it pays for.
   NULL rule = use the default rules. @BillingFrom NULL = leave it as it is. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Tenant_SetBillingRules
    @TenantId UNIQUEIDENTIFIER, @DueDay TINYINT = NULL, @GraceDays SMALLINT = NULL, @AutoBlock BIT = NULL, @BillingFrom DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Vaikunth_Tenants
    SET DueDay = @DueDay, GraceDays = @GraceDays, AutoBlock = @AutoBlock, BillingFrom = ISNULL(@BillingFrom, BillingFrom)
    WHERE TenantId = @TenantId;
    SELECT @@ROWCOUNT AS Result;
END
GO

/* The site sets this after working out who is too late (and clears it after a payment or for a free plan). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Tenant_SetBlocked @TenantId UNIQUEIDENTIFIER, @Blocked BIT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Vaikunth_Tenants SET BillingBlocked = @Blocked WHERE TenantId = @TenantId AND BillingBlocked <> @Blocked;
END
GO

/* Clients that can't be used right now (paused or blocked): signed-in people of these clients are signed out. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Tenant_ListLocked
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TenantId FROM dbo.Vaikunth_Tenants WHERE IsActive = 0 OR BillingBlocked = 1;
END
GO

/* =============================== documents =============================== */
/* Files the person owns or was shared, newest first. @AppKind NULL = all the file apps (the launcher). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Document_Recent @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @AppKind TINYINT = NULL, @Take INT = 20
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP (@Take) d.DocumentId, d.AppKind, d.FileName, u.DisplayName AS CreatedByName, d.UpdatedUtc,
           CAST(CASE WHEN st.UserId IS NULL THEN 0 ELSE 1 END AS BIT) AS IsStarred
    FROM dbo.Vaikunth_Documents d
    JOIN dbo.Vaikunth_Users u ON u.UserId = d.CreatedBy
    LEFT JOIN dbo.Vaikunth_DocumentStars st ON st.DocumentId = d.DocumentId AND st.UserId = @UserId
    WHERE d.TenantId = @TenantId AND d.IsDeleted = 0
      AND (@AppKind IS NULL OR d.AppKind = @AppKind)
      AND (d.CreatedBy = @UserId OR EXISTS (SELECT 1 FROM dbo.Vaikunth_DocumentShares s WHERE s.DocumentId = d.DocumentId AND s.UserId = @UserId))
    ORDER BY d.UpdatedUtc DESC;
END
GO

/* One file's details and where its content is on the server (StoragePath). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Document_Get @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @DocumentId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    SELECT d.DocumentId, d.AppKind, d.FileName, d.StoragePath, d.CreatedBy, u.DisplayName AS CreatedByName, d.CreatedUtc, d.UpdatedUtc,
           CAST(CASE WHEN st.UserId IS NULL THEN 0 ELSE 1 END AS BIT) AS IsStarred
    FROM dbo.Vaikunth_Documents d
    JOIN dbo.Vaikunth_Users u ON u.UserId = d.CreatedBy
    LEFT JOIN dbo.Vaikunth_DocumentStars st ON st.DocumentId = d.DocumentId AND st.UserId = @UserId
    WHERE d.DocumentId = @DocumentId AND d.TenantId = @TenantId AND d.IsDeleted = 0
      AND (d.CreatedBy = @UserId OR EXISTS (SELECT 1 FROM dbo.Vaikunth_DocumentShares s WHERE s.DocumentId = d.DocumentId AND s.UserId = @UserId));
END
GO

/* Records a save. The app has already written the content to a temporary file; it puts the file in place only when
   this returns Result 1. No row = the person may not edit it; Result -1 = the client's storage is full.
   Keeps Vaikunth_Tenants.StorageUsedBytes in step. Returns the StoragePath to use. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Document_Save
    @DocumentId UNIQUEIDENTIFIER, @IsNew BIT, @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @AppKind TINYINT,
    @FileName NVARCHAR(200), @StoragePath NVARCHAR(400), @SizeBytes BIGINT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @Old BIGINT = 0, @Quota BIGINT, @Used BIGINT, @Path NVARCHAR(400) = @StoragePath;
    SELECT @Quota = CAST(ISNULL(t.StorageQuotaMbOverride, p.StorageQuotaMb) AS BIGINT) * 1048576, @Used = t.StorageUsedBytes
    FROM dbo.Vaikunth_Tenants t JOIN dbo.Vaikunth_Plans p ON p.PlanId = t.PlanId WHERE t.TenantId = @TenantId AND t.IsActive = 1 AND t.BillingBlocked = 0;
    IF @Quota IS NULL RETURN;   -- client missing or switched off
    IF @IsNew = 0
        SELECT @Old = SizeBytes, @Path = CASE WHEN StoragePath = N'' THEN @StoragePath ELSE StoragePath END
        FROM dbo.Vaikunth_Documents WHERE DocumentId = @DocumentId AND TenantId = @TenantId;
    IF @Used - @Old + @SizeBytes > @Quota BEGIN SELECT -1 AS Result, @Path AS StoragePath; RETURN; END

    BEGIN TRAN;
    IF @IsNew = 1
        INSERT dbo.Vaikunth_Documents (DocumentId, TenantId, AppKind, FileName, StoragePath, SizeBytes, CreatedBy, UpdatedBy)
        VALUES (@DocumentId, @TenantId, @AppKind, @FileName, @Path, @SizeBytes, @UserId, @UserId);
    ELSE
    BEGIN
        UPDATE d SET FileName = @FileName, StoragePath = @Path, SizeBytes = @SizeBytes, UpdatedUtc = SYSUTCDATETIME(), UpdatedBy = @UserId
        FROM dbo.Vaikunth_Documents d
        WHERE d.DocumentId = @DocumentId AND d.TenantId = @TenantId AND d.IsDeleted = 0
          AND (d.CreatedBy = @UserId OR EXISTS (SELECT 1 FROM dbo.Vaikunth_DocumentShares s WHERE s.DocumentId = d.DocumentId AND s.UserId = @UserId AND s.CanEdit = 1));
        IF @@ROWCOUNT = 0 BEGIN ROLLBACK; RETURN; END
    END
    UPDATE dbo.Vaikunth_Tenants SET StorageUsedBytes = StorageUsedBytes - @Old + @SizeBytes WHERE TenantId = @TenantId;
    COMMIT;
    SELECT 1 AS Result, @Path AS StoragePath;
END
GO

/* Share a file with someone of the same client (Shashwat Reader › Send for signature). Result 1 = shared, 0 = not allowed. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Document_Share
    @TenantId UNIQUEIDENTIFIER, @SharerId UNIQUEIDENTIFIER, @DocumentId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @CanEdit BIT
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_Documents d
                   WHERE d.DocumentId = @DocumentId AND d.TenantId = @TenantId AND d.IsDeleted = 0
                     AND (d.CreatedBy = @SharerId OR EXISTS (SELECT 1 FROM dbo.Vaikunth_DocumentShares s WHERE s.DocumentId = d.DocumentId AND s.UserId = @SharerId AND s.CanEdit = 1)))
       OR NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_Users u WHERE u.UserId = @UserId AND u.TenantId = @TenantId AND u.IsActive = 1)
    BEGIN SELECT 0 AS Result; RETURN; END
    IF EXISTS (SELECT 1 FROM dbo.Vaikunth_Documents WHERE DocumentId = @DocumentId AND CreatedBy = @UserId) BEGIN SELECT 1 AS Result; RETURN; END
    MERGE dbo.Vaikunth_DocumentShares AS t
    USING (SELECT @DocumentId AS DocumentId, @UserId AS UserId) AS s ON t.DocumentId = s.DocumentId AND t.UserId = s.UserId
    WHEN MATCHED THEN UPDATE SET CanEdit = CASE WHEN t.CanEdit = 1 OR @CanEdit = 1 THEN 1 ELSE 0 END
    WHEN NOT MATCHED THEN INSERT (DocumentId, UserId, CanEdit) VALUES (@DocumentId, @UserId, @CanEdit);
    SELECT 1 AS Result;
END
GO
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Document_SetStarred @UserId UNIQUEIDENTIFIER, @DocumentId UNIQUEIDENTIFIER, @IsStarred BIT
AS
BEGIN
    IF @IsStarred = 1 AND NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_DocumentStars WHERE DocumentId = @DocumentId AND UserId = @UserId)
        INSERT dbo.Vaikunth_DocumentStars (DocumentId, UserId) VALUES (@DocumentId, @UserId);
    ELSE IF @IsStarred = 0
        DELETE dbo.Vaikunth_DocumentStars WHERE DocumentId = @DocumentId AND UserId = @UserId;
END
GO

/* Soft delete; only the person who created it. IsDeleted = 1, the file stays on the server. Frees the client's storage. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Document_Delete @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @DocumentId UNIQUEIDENTIFIER
AS
BEGIN
    SET XACT_ABORT ON;
    DECLARE @Size BIGINT;
    SELECT @Size = SizeBytes FROM dbo.Vaikunth_Documents WHERE DocumentId = @DocumentId AND TenantId = @TenantId AND CreatedBy = @UserId AND IsDeleted = 0;
    IF @Size IS NULL RETURN;
    BEGIN TRAN;
        UPDATE dbo.Vaikunth_Documents SET IsDeleted = 1, DeletedBy = @UserId, DeletedUtc = SYSUTCDATETIME() WHERE DocumentId = @DocumentId;
        UPDATE dbo.Vaikunth_Tenants SET StorageUsedBytes = StorageUsedBytes - @Size WHERE TenantId = @TenantId;
    COMMIT;
END
GO

/* ---------- moving old content out of the database (only after an upgrade) ---------- */
/* The next files of one app still waiting in Vaikunth_DocumentsToMove. Nothing when there is nothing to move. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_DocumentMove_Next @AppKind TINYINT, @Take INT = 50
AS
BEGIN
    SET NOCOUNT ON;
    IF OBJECT_ID(N'dbo.Vaikunth_DocumentsToMove', N'U') IS NULL RETURN;
    EXEC sys.sp_executesql N'SELECT TOP (@Take) d.DocumentId, d.TenantId, d.AppKind, m.Content
        FROM dbo.Vaikunth_DocumentsToMove m JOIN dbo.Vaikunth_Documents d ON d.DocumentId = m.DocumentId
        WHERE d.AppKind = @AppKind;', N'@AppKind TINYINT, @Take INT', @AppKind, @Take;
END
GO

/* One moved file is now on the server: record where, fix its size (the client's storage too), remove the copy. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_DocumentMove_Done @DocumentId UNIQUEIDENTIFIER, @StoragePath NVARCHAR(400), @SizeBytes BIGINT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF OBJECT_ID(N'dbo.Vaikunth_DocumentsToMove', N'U') IS NULL RETURN;
    DECLARE @Old BIGINT, @TenantId UNIQUEIDENTIFIER, @IsDeleted BIT;
    SELECT @Old = SizeBytes, @TenantId = TenantId, @IsDeleted = IsDeleted FROM dbo.Vaikunth_Documents WHERE DocumentId = @DocumentId;
    BEGIN TRAN;
        UPDATE dbo.Vaikunth_Documents SET StoragePath = @StoragePath, SizeBytes = @SizeBytes WHERE DocumentId = @DocumentId;
        IF @IsDeleted = 0 UPDATE dbo.Vaikunth_Tenants SET StorageUsedBytes = StorageUsedBytes - @Old + @SizeBytes WHERE TenantId = @TenantId;
        EXEC sys.sp_executesql N'DELETE dbo.Vaikunth_DocumentsToMove WHERE DocumentId = @Id;', N'@Id UNIQUEIDENTIFIER', @DocumentId;
    COMMIT;
END
IF OBJECT_ID(N'dbo.Vaikunth_DocumentsToMove', N'U') IS NOT NULL
    EXEC sys.sp_executesql N'IF NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_DocumentsToMove) DROP TABLE dbo.Vaikunth_DocumentsToMove;';
GO


/* ===================== Vaijayanti Days ===================== */
/* Events a person owns or is invited to that overlap [@From, @To); or one event (@EventId). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Event_List
    @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @From DATETIME2(0) = NULL, @To DATETIME2(0) = NULL, @EventId UNIQUEIDENTIFIER = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT e.EventId, e.OwnerId, ISNULL(o.DisplayName, N'') AS OwnerName, e.Title, e.StartUtc, e.EndUtc, e.AllDay, e.Location, e.Notes, e.Color
    FROM dbo.Vaikunth_Events e
    LEFT JOIN dbo.Vaikunth_Users o ON o.UserId = e.OwnerId
    WHERE e.TenantId = @TenantId
      AND (e.OwnerId = @UserId OR EXISTS (SELECT 1 FROM dbo.Vaikunth_EventPeople p WHERE p.EventId = e.EventId AND p.UserId = @UserId))
      AND (@EventId IS NULL OR e.EventId = @EventId)
      AND (@From IS NULL OR e.EndUtc > @From) AND (@To IS NULL OR e.StartUtc < @To)
    ORDER BY e.StartUtc;
END
GO
/* The invited people of the same events as Vaikunth_Event_List. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Event_People
    @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @From DATETIME2(0) = NULL, @To DATETIME2(0) = NULL, @EventId UNIQUEIDENTIFIER = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT p.EventId, p.UserId, u.DisplayName AS Name, u.Email, p.Response
    FROM dbo.Vaikunth_EventPeople p
    JOIN dbo.Vaikunth_Events e ON e.EventId = p.EventId
    JOIN dbo.Vaikunth_Users u ON u.UserId = p.UserId
    WHERE e.TenantId = @TenantId
      AND (e.OwnerId = @UserId OR EXISTS (SELECT 1 FROM dbo.Vaikunth_EventPeople me WHERE me.EventId = e.EventId AND me.UserId = @UserId))
      AND (@EventId IS NULL OR e.EventId = @EventId)
      AND (@From IS NULL OR e.EndUtc > @From) AND (@To IS NULL OR e.StartUtc < @To)
    ORDER BY u.DisplayName;
END
GO
/* Add or change an event; only its owner can change it. @People: the invited people's ids, comma separated
   (only people of the same company count). Result 1 = saved, 0 = not yours or not found. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Event_Save
    @EventId UNIQUEIDENTIFIER, @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @Title NVARCHAR(200),
    @StartUtc DATETIME2(0), @EndUtc DATETIME2(0), @AllDay BIT, @Location NVARCHAR(200), @Notes NVARCHAR(4000),
    @Color VARCHAR(20), @People NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Owner UNIQUEIDENTIFIER = (SELECT OwnerId FROM dbo.Vaikunth_Events WHERE EventId = @EventId AND TenantId = @TenantId);
    IF EXISTS (SELECT 1 FROM dbo.Vaikunth_Events WHERE EventId = @EventId) AND (@Owner IS NULL OR @Owner <> @UserId)
    BEGIN SELECT 0 AS Result; RETURN; END
    DECLARE @Invited TABLE (UserId UNIQUEIDENTIFIER PRIMARY KEY);
    INSERT @Invited (UserId)
    SELECT DISTINCT u.UserId FROM STRING_SPLIT(ISNULL(@People, N''), N',') x
    JOIN dbo.Vaikunth_Users u ON u.UserId = TRY_CONVERT(UNIQUEIDENTIFIER, LTRIM(RTRIM(x.value)))
    WHERE u.TenantId = @TenantId AND u.UserId <> @UserId;
    BEGIN TRAN;
    IF @Owner IS NULL
        INSERT dbo.Vaikunth_Events (EventId, TenantId, OwnerId, Title, StartUtc, EndUtc, AllDay, Location, Notes, Color)
        VALUES (@EventId, @TenantId, @UserId, @Title, @StartUtc, @EndUtc, @AllDay, @Location, @Notes, @Color);
    ELSE
        UPDATE dbo.Vaikunth_Events SET Title = @Title, StartUtc = @StartUtc, EndUtc = @EndUtc, AllDay = @AllDay, Location = @Location,
            Notes = @Notes, Color = @Color, UpdatedUtc = SYSUTCDATETIME() WHERE EventId = @EventId;
    DELETE p FROM dbo.Vaikunth_EventPeople p WHERE p.EventId = @EventId AND NOT EXISTS (SELECT 1 FROM @Invited i WHERE i.UserId = p.UserId);
    INSERT dbo.Vaikunth_EventPeople (EventId, UserId)
    SELECT @EventId, i.UserId FROM @Invited i WHERE NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_EventPeople p WHERE p.EventId = @EventId AND p.UserId = i.UserId);
    COMMIT;
    SELECT 1 AS Result;
END
GO
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Event_Delete @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @EventId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    DELETE dbo.Vaikunth_Events WHERE EventId = @EventId AND TenantId = @TenantId AND OwnerId = @UserId;
    SELECT @@ROWCOUNT AS Result;
END
GO
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Event_Respond @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @EventId UNIQUEIDENTIFIER, @Response TINYINT
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE p SET Response = @Response FROM dbo.Vaikunth_EventPeople p
    JOIN dbo.Vaikunth_Events e ON e.EventId = p.EventId
    WHERE p.EventId = @EventId AND p.UserId = @UserId AND e.TenantId = @TenantId;
    SELECT @@ROWCOUNT AS Result;
END
GO

/* ===================== Sudarshana Inbox ===================== */
/* A folder (@Folder) or every starred message (@Starred = 1), newest first. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Mail_List
    @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @Folder TINYINT = NULL, @Starred BIT = 0, @Take INT = 200
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP (@Take) m.MessageId, b.Folder, m.FromUserId, ISNULL(f.DisplayName, N'') AS FromName, ISNULL(f.Email, N'') AS FromEmail,
           m.ToText, m.Subject, m.Preview, ISNULL(m.SentUtc, m.UpdatedUtc) AS WhenUtc, b.IsRead, b.IsStarred,
           CAST(CASE WHEN m.SentUtc IS NULL THEN 1 ELSE 0 END AS BIT) AS IsDraft
    FROM dbo.Vaikunth_MailBox b
    JOIN dbo.Vaikunth_Mail m ON m.MessageId = b.MessageId
    LEFT JOIN dbo.Vaikunth_Users f ON f.UserId = m.FromUserId
    WHERE b.UserId = @UserId AND m.TenantId = @TenantId
      AND ((@Starred = 1 AND b.IsStarred = 1 AND b.Folder <> 4) OR (@Starred = 0 AND b.Folder = @Folder))
    ORDER BY ISNULL(m.SentUtc, m.UpdatedUtc) DESC;
END
GO
/* Open a message (it becomes read). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Mail_Get @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @MessageId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Vaikunth_MailBox SET IsRead = 1 WHERE MessageId = @MessageId AND UserId = @UserId;
    SELECT m.MessageId, b.Folder, m.FromUserId, ISNULL(f.DisplayName, N'') AS FromName, ISNULL(f.Email, N'') AS FromEmail,
           m.ToText, m.CcText, m.Subject, m.BodyHtml, ISNULL(m.SentUtc, m.UpdatedUtc) AS WhenUtc, b.IsRead, b.IsStarred,
           CAST(CASE WHEN m.SentUtc IS NULL THEN 1 ELSE 0 END AS BIT) AS IsDraft
    FROM dbo.Vaikunth_MailBox b
    JOIN dbo.Vaikunth_Mail m ON m.MessageId = b.MessageId
    LEFT JOIN dbo.Vaikunth_Users f ON f.UserId = m.FromUserId
    WHERE b.UserId = @UserId AND b.MessageId = @MessageId AND m.TenantId = @TenantId;
END
GO
/* Keep a draft (@IsDraft = 1) or send. Sending puts it in the sender's Sent and in each recipient's Inbox
   (@Recipients: ids, comma separated; only active people of the same company). Result 1 = done, 0 = not yours. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Mail_Save
    @MessageId UNIQUEIDENTIFIER, @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @ToText NVARCHAR(2000), @CcText NVARCHAR(2000),
    @Subject NVARCHAR(300), @BodyHtml NVARCHAR(MAX), @Preview NVARCHAR(300), @IsDraft BIT, @Recipients NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Exists BIT = CASE WHEN EXISTS (SELECT 1 FROM dbo.Vaikunth_Mail WHERE MessageId = @MessageId) THEN 1 ELSE 0 END;
    IF @Exists = 1 AND NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_Mail WHERE MessageId = @MessageId AND TenantId = @TenantId AND FromUserId = @UserId AND SentUtc IS NULL)
    BEGIN SELECT 0 AS Result; RETURN; END
    BEGIN TRAN;
    IF @Exists = 0
        INSERT dbo.Vaikunth_Mail (MessageId, TenantId, FromUserId, ToText, CcText, Subject, BodyHtml, Preview, SentUtc)
        VALUES (@MessageId, @TenantId, @UserId, @ToText, @CcText, @Subject, @BodyHtml, @Preview, CASE WHEN @IsDraft = 1 THEN NULL ELSE SYSUTCDATETIME() END);
    ELSE
        UPDATE dbo.Vaikunth_Mail SET ToText = @ToText, CcText = @CcText, Subject = @Subject, BodyHtml = @BodyHtml, Preview = @Preview,
            SentUtc = CASE WHEN @IsDraft = 1 THEN NULL ELSE SYSUTCDATETIME() END, UpdatedUtc = SYSUTCDATETIME()
        WHERE MessageId = @MessageId;
    MERGE dbo.Vaikunth_MailBox AS t
    USING (SELECT @MessageId AS MessageId, @UserId AS UserId) AS s ON t.MessageId = s.MessageId AND t.UserId = s.UserId
    WHEN MATCHED THEN UPDATE SET Folder = CASE WHEN @IsDraft = 1 THEN 3 ELSE 2 END, IsRead = 1
    WHEN NOT MATCHED THEN INSERT (MessageId, UserId, Folder, IsRead) VALUES (@MessageId, @UserId, CASE WHEN @IsDraft = 1 THEN 3 ELSE 2 END, 1);
    IF @IsDraft = 0
        INSERT dbo.Vaikunth_MailBox (MessageId, UserId, Folder, IsRead)
        SELECT DISTINCT @MessageId, u.UserId, 1, 0
        FROM STRING_SPLIT(ISNULL(@Recipients, N''), N',') x
        JOIN dbo.Vaikunth_Users u ON u.UserId = TRY_CONVERT(UNIQUEIDENTIFIER, LTRIM(RTRIM(x.value)))
        WHERE u.TenantId = @TenantId AND u.IsActive = 1 AND u.UserId <> @UserId
          AND NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_MailBox b WHERE b.MessageId = @MessageId AND b.UserId = u.UserId);
    COMMIT;
    SELECT 1 AS Result;
END
GO
/* Move to a folder, or set read / starred (NULL = leave as it is). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Mail_Update
    @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @MessageId UNIQUEIDENTIFIER, @Folder TINYINT = NULL, @IsRead BIT = NULL, @IsStarred BIT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE b SET Folder = ISNULL(@Folder, b.Folder), IsRead = ISNULL(@IsRead, b.IsRead), IsStarred = ISNULL(@IsStarred, b.IsStarred)
    FROM dbo.Vaikunth_MailBox b JOIN dbo.Vaikunth_Mail m ON m.MessageId = b.MessageId
    WHERE b.MessageId = @MessageId AND b.UserId = @UserId AND m.TenantId = @TenantId;
    SELECT @@ROWCOUNT AS Result;
END
GO
/* Delete for this person: from any folder it goes to Trash; from Trash it is gone (and the message too, once nobody has it). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Mail_Delete @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER, @MessageId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Folder TINYINT = (SELECT b.Folder FROM dbo.Vaikunth_MailBox b JOIN dbo.Vaikunth_Mail m ON m.MessageId = b.MessageId
                               WHERE b.MessageId = @MessageId AND b.UserId = @UserId AND m.TenantId = @TenantId);
    IF @Folder IS NULL BEGIN SELECT 0 AS Result; RETURN; END
    IF @Folder = 4 OR @Folder = 3
    BEGIN
        DELETE dbo.Vaikunth_MailBox WHERE MessageId = @MessageId AND UserId = @UserId;
        IF NOT EXISTS (SELECT 1 FROM dbo.Vaikunth_MailBox WHERE MessageId = @MessageId) DELETE dbo.Vaikunth_Mail WHERE MessageId = @MessageId;
        SELECT 2 AS Result;   -- gone for good
    END
    ELSE
    BEGIN
        UPDATE dbo.Vaikunth_MailBox SET Folder = 4 WHERE MessageId = @MessageId AND UserId = @UserId;
        SELECT 1 AS Result;   -- in Trash
    END
END
GO
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Mail_Counts @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    SELECT ISNULL(SUM(CASE WHEN b.Folder = 1 AND b.IsRead = 0 THEN 1 ELSE 0 END), 0) AS UnreadInbox,
           ISNULL(SUM(CASE WHEN b.Folder = 3 THEN 1 ELSE 0 END), 0) AS Drafts,
           ISNULL(SUM(CASE WHEN b.IsStarred = 1 AND b.Folder <> 4 THEN 1 ELSE 0 END), 0) AS Starred,
           ISNULL(SUM(CASE WHEN b.Folder = 4 THEN 1 ELSE 0 END), 0) AS Trash
    FROM dbo.Vaikunth_MailBox b JOIN dbo.Vaikunth_Mail m ON m.MessageId = b.MessageId
    WHERE b.UserId = @UserId AND m.TenantId = @TenantId;
END
GO

/* =============================== compliance (v54) =============================== */
/* Sensitivity label on each file (the label set itself is in Vaikunth_ComplianceSettings, key "labels"). */
IF COL_LENGTH(N'dbo.Vaikunth_Documents', N'LabelKey') IS NULL
    ALTER TABLE dbo.Vaikunth_Documents ADD LabelKey NVARCHAR(40) NULL, LabelBy UNIQUEIDENTIFIER NULL, LabelUtc DATETIME2(3) NULL;
GO

/* A client admin's compliance settings as JSON: labels, retention, cases (eDiscovery + legal holds), addins. */
IF OBJECT_ID(N'dbo.Vaikunth_ComplianceSettings', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_ComplianceSettings
(
    TenantId    UNIQUEIDENTIFIER NOT NULL CONSTRAINT FK_Vaikunth_ComplianceSettings_Tenants REFERENCES dbo.Vaikunth_Tenants(TenantId),
    SettingKey  NVARCHAR(40)     NOT NULL,
    Json        NVARCHAR(MAX)    NOT NULL,
    UpdatedBy   UNIQUEIDENTIFIER NULL,
    UpdatedUtc  DATETIME2(3)     NOT NULL CONSTRAINT DF_Vaikunth_ComplianceSettings_Updated DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Vaikunth_ComplianceSettings PRIMARY KEY (TenantId, SettingKey)
);
GO

/* The audit log: who opened, downloaded, printed, labelled, deleted or held which file, and admin changes. */
IF OBJECT_ID(N'dbo.Vaikunth_Audit', N'U') IS NULL
CREATE TABLE dbo.Vaikunth_Audit
(
    AuditId     BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Vaikunth_Audit PRIMARY KEY,
    TenantId    UNIQUEIDENTIFIER NOT NULL,
    UserId      UNIQUEIDENTIFIER NULL,          -- NULL = the system (a retention rule)
    AtUtc       DATETIME2(3)     NOT NULL CONSTRAINT DF_Vaikunth_Audit_At DEFAULT (SYSUTCDATETIME()),
    Action      NVARCHAR(40)     NOT NULL,
    DocumentId  UNIQUEIDENTIFIER NULL,
    Detail      NVARCHAR(1000)   NOT NULL CONSTRAINT DF_Vaikunth_Audit_Detail DEFAULT (N'')
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Vaikunth_Audit_Tenant' AND object_id = OBJECT_ID(N'dbo.Vaikunth_Audit'))
    CREATE INDEX IX_Vaikunth_Audit_Tenant ON dbo.Vaikunth_Audit (TenantId, AtUtc DESC) INCLUDE (Action, DocumentId);
GO

CREATE OR ALTER PROCEDURE dbo.Vaikunth_Compliance_Get @TenantId UNIQUEIDENTIFIER, @SettingKey NVARCHAR(40)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT Json FROM dbo.Vaikunth_ComplianceSettings WHERE TenantId = @TenantId AND SettingKey = @SettingKey;
END
GO
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Compliance_Set @TenantId UNIQUEIDENTIFIER, @SettingKey NVARCHAR(40), @Json NVARCHAR(MAX), @UserId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.Vaikunth_ComplianceSettings SET Json = @Json, UpdatedBy = @UserId, UpdatedUtc = SYSUTCDATETIME()
    WHERE TenantId = @TenantId AND SettingKey = @SettingKey;
    IF @@ROWCOUNT = 0
        INSERT dbo.Vaikunth_ComplianceSettings (TenantId, SettingKey, Json, UpdatedBy) VALUES (@TenantId, @SettingKey, @Json, @UserId);
END
GO

/* Every file of a client that isn't deleted, for admins (labels, retention, eDiscovery). */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Document_TenantList @TenantId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    SELECT d.DocumentId, d.AppKind, d.FileName, d.CreatedBy, u.DisplayName AS CreatedByName, d.CreatedUtc, d.UpdatedUtc,
           d.SizeBytes, d.StoragePath, d.LabelKey
    FROM dbo.Vaikunth_Documents d JOIN dbo.Vaikunth_Users u ON u.UserId = d.CreatedBy
    WHERE d.TenantId = @TenantId AND d.IsDeleted = 0
    ORDER BY d.UpdatedUtc DESC;
END
GO
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Document_GetLabel @TenantId UNIQUEIDENTIFIER, @DocumentId UNIQUEIDENTIFIER
AS
BEGIN
    SET NOCOUNT ON;
    SELECT LabelKey FROM dbo.Vaikunth_Documents WHERE DocumentId = @DocumentId AND TenantId = @TenantId;
END
GO
/* The app checks that the person may open the file before it calls this. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Document_SetLabel @TenantId UNIQUEIDENTIFIER, @DocumentId UNIQUEIDENTIFIER, @LabelKey NVARCHAR(40), @UserId UNIQUEIDENTIFIER
AS
BEGIN
    UPDATE dbo.Vaikunth_Documents SET LabelKey = @LabelKey, LabelBy = @UserId, LabelUtc = SYSUTCDATETIME()
    WHERE DocumentId = @DocumentId AND TenantId = @TenantId AND IsDeleted = 0;
END
GO
/* Soft delete by an admin or a retention rule (@UserId NULL), whoever made the file. Legal holds are checked by the app. */
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Document_AdminDelete @TenantId UNIQUEIDENTIFIER, @DocumentId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER = NULL
AS
BEGIN
    SET XACT_ABORT ON;
    DECLARE @Size BIGINT;
    SELECT @Size = SizeBytes FROM dbo.Vaikunth_Documents WHERE DocumentId = @DocumentId AND TenantId = @TenantId AND IsDeleted = 0;
    IF @Size IS NULL RETURN;
    BEGIN TRAN;
        UPDATE dbo.Vaikunth_Documents SET IsDeleted = 1, DeletedBy = @UserId, DeletedUtc = SYSUTCDATETIME() WHERE DocumentId = @DocumentId;
        UPDATE dbo.Vaikunth_Tenants SET StorageUsedBytes = StorageUsedBytes - @Size WHERE TenantId = @TenantId;
    COMMIT;
END
GO
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Audit_Add @TenantId UNIQUEIDENTIFIER, @UserId UNIQUEIDENTIFIER = NULL, @Action NVARCHAR(40),
    @DocumentId UNIQUEIDENTIFIER = NULL, @Detail NVARCHAR(1000) = N''
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.Vaikunth_Audit (TenantId, UserId, Action, DocumentId, Detail) VALUES (@TenantId, @UserId, @Action, @DocumentId, ISNULL(@Detail, N''));
END
GO
CREATE OR ALTER PROCEDURE dbo.Vaikunth_Audit_List @TenantId UNIQUEIDENTIFIER, @Take INT = 500, @Action NVARCHAR(40) = NULL, @DocumentId UNIQUEIDENTIFIER = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP (@Take) a.AtUtc, a.UserId, ISNULL(u.DisplayName, N'System') AS UserName, a.Action, a.DocumentId,
           ISNULL(d.FileName, N'') AS FileName, a.Detail
    FROM dbo.Vaikunth_Audit a
    LEFT JOIN dbo.Vaikunth_Users u ON u.UserId = a.UserId
    LEFT JOIN dbo.Vaikunth_Documents d ON d.DocumentId = a.DocumentId
    WHERE a.TenantId = @TenantId AND (@Action IS NULL OR a.Action = @Action) AND (@DocumentId IS NULL OR a.DocumentId = @DocumentId)
    ORDER BY a.AtUtc DESC, a.AuditId DESC;
END
GO

PRINT N'Vaikunth Desk database is up to date.';
GO
