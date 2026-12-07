# Карта БД Conditera (фактическая)

Дата: 2026-12-07 · моделей в схеме: 48 · таблиц в БД: 48 · триггеров: 0 · представлений: 0

Сгенерировано scripts/db-audit.py из prisma/schema.prisma, db/custom.db и обращений src/**. Машиночитаемая версия: db-map.json.

## Сводка расхождений схема ↔ фактическая БД

- Модели без таблицы в БД: **нет**
- Таблицы без модели (legacy): **нет**
- Триггеры: нет (инварианты держит приложение и транзакции)
- Представления: нет

## Модели

### User · полей 12 · связей 0 · строк в БД 16

- `id` String PK · default=cuid()
- `email` String UNIQUE
- `passwordHash` String
- `name` String
- `phone` String
- `role` String default="BUYER") // значение из реестра src/lib/roles.ts (BUYER | CONFECTIONER | ADMIN | ...
- `city` String
- `pdnConsentAt` DateTime
- `emailConfirmedAt` DateTime
- `telegramChatId` String UNIQUE
- `createdAt` DateTime default=now()
- `updatedAt` DateTime @upd
- @@INDEX (role)
- Уникальные индексы в БД: User_telegramChatId_key, User_email_key
- Обращения приложения: **29** вызовов в 19 файлах
- Ключевые операции: findUnique×14, findMany×6, update×5, create×2, groupBy×1, findFirst×1

### PlatformSettings · полей 6 · связей 1 · строк в БД 1

- `id` String PK · default="default"
- `platformPaymentsEnabled` Boolean default=true
- `directBankEnabled` Boolean default=true
- `directCashEnabled` Boolean default=false
- `updatedById` String
- `updatedAt` DateTime @upd
- `updatedBy` → **User** (updatedById ↔ id) onDelete=restrict
- Обращения приложения: **4** вызовов в 3 файлах
- Ключевые операции: upsert×3, update×1

### SettingAuditLog · полей 7 · связей 1 · строк в БД 2

- `id` String PK · default=cuid()
- `scope` String
- `key` String
- `oldValue` String
- `newValue` String
- `actorId` String
- `createdAt` DateTime default=now()
- `actor` → **User** (actorId ↔ id) onDelete=restrict
- @@INDEX (scope, createdAt)
- Обращения приложения: **2** вызовов в 1 файлах
- Ключевые операции: findMany×1, createMany×1

### Payment · полей 9 · связей 1 · строк в БД 5

- `id` String PK · default=cuid()
- `orderId` String
- `provider` String default="YOOKASSA"
- `providerPaymentId` String UNIQUE
- `idempotencyKey` String UNIQUE
- `amountKopecks` Int
- `status` String default="PENDING"
- `confirmationUrl` String
- `metadataJson` String
- `order` → **Order** (orderId ↔ id) onDelete=restrict
- Уникальные индексы в БД: Payment_idempotencyKey_key, Payment_providerPaymentId_key
- Обращения приложения: **13** вызовов в 5 файлах
- Ключевые операции: findUnique×5, updateMany×4, update×2, create×1, findMany×1

### DirectPaymentLog · полей 7 · связей 2 · строк в БД 1

- `id` String PK · default=cuid()
- `orderId` String
- `method` String
- `amountKopecks` Int
- `note` String
- `confirmedById` String
- `confirmedAt` DateTime default=now()
- `order` → **Order** (orderId ↔ id) onDelete=restrict
- `confirmer` → **User** (confirmedById ↔ id) onDelete=restrict
- @@INDEX (orderId)
- Обращения приложения: **1** вызовов в 1 файлах
- Ключевые операции: create×1

### TelegramLinkCode · полей 6 · связей 1 · строк в БД 0

- `id` String PK · default=cuid()
- `code` String UNIQUE
- `userId` String
- `expiresAt` DateTime
- `usedAt` DateTime
- `createdAt` DateTime default=now()
- `user` → **User** (userId ↔ id) onDelete=Cascade
- @@INDEX (userId)
- Уникальные индексы в БД: TelegramLinkCode_code_key
- Обращения приложения: **4** вызовов в 2 файлах
- Ключевые операции: findUnique×1, update×1, create×1, deleteMany×1

### SocialPost · полей 14 · связей 1 · строк в БД 0

- `id` String PK · default=cuid()
- `authorId` String
- `targetType` String
- `targetId` String
- `caption` String
- `mediaUrl` String
- `channels` String
- `status` String default="ON_REVIEW"
- `scheduledAt` DateTime
- `reviewerId` String
- `reviewedAt` DateTime
- `reviewComment` String
- `publishedAt` DateTime
- `externalUrls` String
- `author` → **User** (authorId ↔ id) onDelete=Cascade
- Обращения приложения: **10** вызовов в 4 файлах
- Ключевые операции: findUnique×4, update×3, findMany×2, create×1

### Service · полей 11 · связей 1 · строк в БД 2

- `id` String PK · default=cuid()
- `ownerUserId` String
- `kind` String
- `title` String
- `description` String
- `priceKopecks` Int default=0
- `durationMin` Int
- `city` String
- `isActive` Boolean default=true
- `createdAt` DateTime default=now()
- `updatedAt` DateTime @upd
- `owner` → **User** (ownerUserId ↔ id) onDelete=Cascade
- @@INDEX (kind)
- @@INDEX (ownerUserId)
- Обращения приложения: **3** вызовов в 2 файлах
- Ключевые операции: findMany×1, create×1, findUnique×1

### ServiceBooking · полей 7 · связей 2 · строк в БД 3

- `id` String PK · default=cuid()
- `serviceId` String
- `userId` String
- `startAt` DateTime
- `endAt` DateTime
- `status` String default="ACTIVE"
- `createdAt` DateTime default=now()
- `service` → **Service** (serviceId ↔ id) onDelete=Cascade
- `user` → **User** (userId ↔ id) onDelete=restrict
- @@INDEX (serviceId, status)
- @@INDEX (userId)
- Обращения приложения: **5** вызовов в 2 файлах
- Ключевые операции: findMany×2, create×1, findUnique×1, update×1

### OrderExecutor · полей 10 · связей 2 · строк в БД 5

- `id` String PK · default=cuid()
- `orderId` String
- `role` String
- `kind` String
- `executorUserId` String
- `dueAt` DateTime
- `status` String default="PENDING"
- `cancelReason` String
- `createdAt` DateTime default=now()
- `updatedAt` DateTime @upd
- `order` → **Order** (orderId ↔ id) onDelete=Cascade
- `executor` → **User** (executorUserId ↔ id) onDelete=restrict
- @@INDEX (orderId)
- @@INDEX (executorUserId)
- Обращения приложения: **9** вызовов в 2 файлах
- Ключевые операции: findMany×5, update×2, create×1, findUnique×1

### OrderExecutorEvent · полей 6 · связей 1 · строк в БД 11

- `id` String PK · default=cuid()
- `executorId` String
- `action` String
- `actorId` String
- `message` String
- `createdAt` DateTime default=now()
- `executor` → **OrderExecutor** (executorId ↔ id) onDelete=Cascade
- @@INDEX (executorId)
- Обращения приложения: **2** вызовов в 1 файлах
- Ключевые операции: create×2

### ResourceReservation · полей 9 · связей 1 · строк в БД 1

- `id` String PK · default=cuid()
- `executorId` String UNIQUE
- `resourceKind` String
- `resourceRef` String
- `qty` Int default=1
- `startAt` DateTime
- `endAt` DateTime
- `status` String default="ACTIVE"
- `createdAt` DateTime default=now()
- `executor` → **OrderExecutor** (executorId ↔ id) onDelete=Cascade
- @@INDEX (resourceKind, resourceRef, status)
- Уникальные индексы в БД: ResourceReservation_executorId_key
- Обращения приложения: **2** вызовов в 2 файлах
- Ключевые операции: findMany×1, update×1

### SupplierItem · полей 10 · связей 1 · строк в БД 9

- `id` String PK · default=cuid()
- `supplierId` String
- `title` String
- `unit` String default="шт"
- `priceKopecks` Int default=0
- `stockQty` Int default=0) // доступный остаток (без резервов
- `reservedQty` Int default=0
- `isActive` Boolean default=true
- `createdAt` DateTime default=now()
- `updatedAt` DateTime @upd
- `supplier` → **User** (supplierId ↔ id) onDelete=Cascade
- @@INDEX (supplierId)
- Обращения приложения: **4** вызовов в 2 файлах
- Ключевые операции: update×3, findMany×1

### PurchaseOrder · полей 7 · связей 2 · строк в БД 8

- `id` String PK · default=cuid()
- `buyerId` String
- `supplierId` String
- `status` String default="RESERVED"
- `totalKopecks` Int default=0
- `createdAt` DateTime default=now()
- `updatedAt` DateTime @upd
- `buyer` → **User** (buyerId ↔ id) onDelete=restrict
- `supplier` → **User** (supplierId ↔ id) onDelete=restrict
- @@INDEX (buyerId)
- @@INDEX (supplierId)
- Обращения приложения: **7** вызовов в 2 файлах
- Ключевые операции: update×3, findUnique×2, findMany×1, create×1

### PurchaseRow · полей 7 · связей 2 · строк в БД 8

- `id` String PK · default=cuid()
- `orderId` String
- `itemId` String
- `titleSnapshot` String
- `unitSnapshot` String
- `priceKopecks` Int
- `qty` Int
- `order` → **PurchaseOrder** (orderId ↔ id) onDelete=Cascade
- `item` → **SupplierItem** (itemId ↔ id) onDelete=restrict
- @@INDEX (orderId)
- Обращения приложения: **1** вызовов в 1 файлах
- Ключевые операции: create×1

### StockJournal · полей 7 · связей 0 · строк в БД 16

- `id` String PK · default=cuid()
- `orderId` String
- `itemId` String
- `direction` String
- `qty` Int default=0
- `note` String
- `createdAt` DateTime default=now()
- @@INDEX (orderId)
- @@INDEX (itemId)
- Обращения приложения: **3** вызовов в 2 файлах
- Ключевые операции: create×3

### EmailActionToken · полей 7 · связей 1 · строк в БД 3

- `id` String PK · default=cuid()
- `userId` String
- `purpose` String
- `tokenHash` String UNIQUE
- `expiresAt` DateTime
- `usedAt` DateTime
- `createdAt` DateTime default=now()
- `user` → **User** (userId ↔ id) onDelete=Cascade
- @@INDEX (userId, purpose)
- Уникальные индексы в БД: EmailActionToken_tokenHash_key
- Обращения приложения: **6** вызовов в 4 файлах
- Ключевые операции: findUnique×2, update×2, create×2

### PersonalMoment · полей 7 · связей 1 · строк в БД 5

- `id` String PK · default=cuid()
- `userId` String
- `title` String
- `eventAt` DateTime
- `status` String default="PLANNING"
- `createdAt` DateTime default=now()
- `updatedAt` DateTime @upd
- `user` → **User** (userId ↔ id) onDelete=Cascade
- @@INDEX (userId)
- Обращения приложения: **6** вызовов в 5 файлах
- Ключевые операции: findUnique×4, findMany×1, create×1

### PersonalMomentPosition · полей 10 · связей 1 · строк в БД 10

- `id` String PK · default=cuid()
- `momentId` String
- `title` String
- `kind` String default="DESSERT"
- `targetQty` Int default=1
- `priceKopecks` Int default=0
- `productId` String
- `isActive` Boolean default=true
- `createdAt` DateTime default=now()
- `updatedAt` DateTime @upd
- `moment` → **PersonalMoment** (momentId ↔ id) onDelete=Cascade
- @@INDEX (momentId)
- Обращения приложения: **3** вызовов в 2 файлах
- Ключевые операции: findMany×1, updateMany×1, create×1

### PersonalMomentEvent · полей 9 · связей 1 · строк в БД 17

- `id` String PK · default=cuid()
- `momentId` String
- `type` String
- `orderRef` String
- `providerOperationId` String
- `refundAmountKopecks` Int
- `refundedTotalKopecks` Int
- `payloadJson` String
- `createdAt` DateTime default=now()
- `moment` → **PersonalMoment** (momentId ↔ id) onDelete=Cascade
- @@UNIQUE (momentId, type, providerOperationId)
- @@INDEX (momentId, type)
- @@INDEX (orderRef)
- Уникальные индексы в БД: PersonalMomentEvent_momentId_type_providerOperationId_key
- Обращения приложения: **1** вызовов в 1 файлах
- Ключевые операции: create×1

### PersonalMomentOrderLink · полей 8 · связей 2 · строк в БД 6

- `id` String PK · default=cuid()
- `momentId` String
- `orderId` String
- `positionIdsJson` String default="[]"
- `amountKopecks` Int default=0
- `status` String default="ACTIVE"
- `createdAt` DateTime default=now()
- `updatedAt` DateTime @upd
- `moment` → **PersonalMoment** (momentId ↔ id) onDelete=Cascade
- `order` → **Order** (orderId ↔ id) onDelete=Cascade
- @@UNIQUE (momentId, orderId)
- @@INDEX (orderId)
- @@INDEX (status)
- Уникальные индексы в БД: PersonalMomentOrderLink_momentId_orderId_key
- Обращения приложения: **7** вызовов в 3 файлах
- Ключевые операции: findFirst×3, create×2, findUnique×1, update×1

### PaymentRefund · полей 8 · связей 1 · строк в БД 6

- `id` String PK · default=cuid()
- `paymentId` String
- `providerRefundId` String UNIQUE
- `amountKopecks` Int
- `status` String default="SUCCEEDED"
- `reason` String
- `actorId` String
- `createdAt` DateTime default=now()
- `payment` → **Payment** (paymentId ↔ id) onDelete=restrict
- @@INDEX (paymentId)
- Уникальные индексы в БД: PaymentRefund_providerRefundId_key
- Обращения приложения: **2** вызовов в 1 файлах
- Ключевые операции: create×1, aggregate×1

### KnowledgeChunk · полей 6 · связей 0 · строк в БД 0

- `id` String PK · default=cuid()
- `source` String
- `chunkIndex` Int
- `title` String
- `text` String
- `createdAt` DateTime default=now()
- @@UNIQUE (source, chunkIndex)
- @@INDEX (source)
- Уникальные индексы в БД: KnowledgeChunk_source_chunkIndex_key
- Обращения приложения: **1** вызовов в 1 файлах
- Ключевые операции: findMany×1

### Session · полей 5 · связей 1 · строк в БД 48

- `id` String PK · default=cuid()
- `token` String UNIQUE
- `userId` String
- `expiresAt` DateTime
- `createdAt` DateTime default=now()
- `user` → **User** (userId ↔ id) onDelete=Cascade
- Уникальные индексы в БД: Session_token_key
- Обращения приложения: **4** вызовов в 1 файлах
- Ключевые операции: create×1, deleteMany×1, findUnique×1, delete×1

### ConfectionerProfile · полей 24 · связей 1 · строк в БД 8

- `id` String PK · default=cuid()
- `userId` String UNIQUE
- `displayName` String
- `city` String
- `about` String
- `activityType` String default="INDIVIDUAL"
- `verified` Boolean default=false
- `avatarUrl` String
- `minOrderKopecks` Int default=0
- `deliveryRadiusKm` Int default=10
- `tariff` String default="BASIC"
- `ratingAvg` Float default=0
- `ratingCount` Int default=0
- `ordersDone` Int default=0
- `balanceKopecks` Int default=0
- `escrowKopecks` Int default=0
- `bankDetails` String
- `paymentInstruction` String
- `acceptPlatform` Boolean default=true)  // принимает оплату через платформу (маршрут А
- `acceptDirectBank` Boolean default=true
- `acceptDirectCash` Boolean default=false
- `inn` String
- `legalForm` String
- `innVerifiedAt` DateTime
- `user` → **User** (userId ↔ id) onDelete=Cascade
- Уникальные индексы в БД: ConfectionerProfile_userId_key
- Обращения приложения: **27** вызовов в 12 файлах
- Ключевые операции: update×15, findUnique×8, upsert×1, count×1, aggregate×1, create×1

### Category · полей 5 · связей 0 · строк в БД 28

- `id` String PK · default=cuid()
- `slug` String UNIQUE
- `name` String
- `emoji` String default="🎂"
- `sortOrder` Int default=0
- Уникальные индексы в БД: Category_slug_key
- Обращения приложения: **1** вызовов в 1 файлах
- Ключевые операции: findMany×1

### Product · полей 22 · связей 2 · строк в БД 29

- `id` String PK · default=cuid()
- `confectionerId` String
- `categoryId` String
- `title` String
- `description` String
- `composition` String
- `allergens` String
- `priceKopecks` Int
- `priceMaxKopecks` Int
- `weightG` Int
- `servings` Int
- `leadTimeDays` Int default=2
- `storage` String
- `imageUrl` String
- `imagesJson` String
- `city` String
- `isActive` Boolean default=true
- `ratingAvg` Float default=0
- `ratingCount` Int default=0
- `ordersCount` Int default=0
- `createdAt` DateTime default=now()
- `updatedAt` DateTime @upd
- `confectioner` → **User** (confectionerId ↔ id) onDelete=Cascade
- `category` → **Category** (categoryId ↔ id) onDelete=restrict
- Обращения приложения: **15** вызовов в 8 файлах
- Ключевые операции: findUnique×5, findMany×3, update×3, count×2, create×1, delete×1

### CartItem · полей 5 · связей 2 · строк в БД 1

- `id` String PK · default=cuid()
- `userId` String
- `productId` String
- `qty` Int default=1
- `createdAt` DateTime default=now()
- `user` → **User** (userId ↔ id) onDelete=Cascade
- `product` → **Product** (productId ↔ id) onDelete=Cascade
- @@UNIQUE (userId, productId)
- Уникальные индексы в БД: CartItem_userId_productId_key
- Обращения приложения: **12** вызовов в 3 файлах
- Ключевые операции: findUnique×3, findMany×2, update×2, groupBy×1, count×1, create×1, delete×1, deleteMany×1

### Order · полей 29 · связей 2 · строк в БД 13

- `id` String PK · default=cuid()
- `number` String UNIQUE
- `buyerId` String
- `confectionerId` String
- `status` String default="AWAITING_PAYMENT"
- `itemsTotalKopecks` Int
- `deliveryFeeKopecks` Int default=0
- `serviceFeeKopecks` Int default=0
- `totalKopecks` Int
- `commissionKopecks` Int default=0
- `masterPayoutKopecks` Int default=0
- `deliveryType` String default="DELIVERY"
- `segment` String default="B2C") // B2C | B2B — сегмент сделки (finance/config.ts
- `promoDiscountKopecks` Int default=0
- `promoPlatformShareKopecks` Int default=0
- `address` String
- `deliveryDate` DateTime
- `deliverySlot` String
- `contactName` String
- `contactPhone` String
- `comment` String
- `handoverCode` String
- `paymentId` String
- `requestId` String
- `paymentMethod` String default="PLATFORM"
- `paymentStatus` String default="UNPAID"
- `paidAt` DateTime
- `executionState` String
- `metadata` String
- `buyer` → **User** (buyerId ↔ id) onDelete=restrict
- `confectioner` → **User** (confectionerId ↔ id) onDelete=restrict
- Уникальные индексы в БД: Order_number_key
- Обращения приложения: **42** вызовов в 18 файлах
- Ключевые операции: update×14, findUnique×13, findMany×4, updateMany×4, count×2, findFirst×2, create×1, groupBy×1

### OrderItem · полей 7 · связей 2 · строк в БД 13

- `id` String PK · default=cuid()
- `orderId` String
- `productId` String
- `titleSnapshot` String
- `qty` Int
- `priceKopecks` Int
- `isCustom` Boolean default=false
- `order` → **Order** (orderId ↔ id) onDelete=Cascade
- `product` → **Product** (productId ↔ id) onDelete=restrict
- Обращения приложения: **3** вызовов в 2 файлах
- Ключевые операции: findFirst×2, create×1

### OrderEvent · полей 6 · связей 1 · строк в БД 14

- `id` String PK · default=cuid()
- `orderId` String
- `status` String
- `actorRole` String
- `message` String
- `createdAt` DateTime default=now()
- `order` → **Order** (orderId ↔ id) onDelete=Cascade
- Обращения приложения: **0** вызовов в 0 файлах

### ProductionStage · полей 6 · связей 1 · строк в БД 0

- `id` String PK · default=cuid()
- `orderId` String
- `name` String
- `seq` Int
- `status` String default="PENDING"
- `doneAt` DateTime
- `order` → **Order** (orderId ↔ id) onDelete=Cascade
- Обращения приложения: **5** вызовов в 2 файлах
- Ключевые операции: count×2, createMany×1, findUnique×1, update×1

### Filling · полей 9 · связей 0 · строк в БД 45

- `id` String PK · default=cuid()
- `name` String UNIQUE
- `description` String
- `flavorGroup` String default="classic") // id группы вкуса (BUILDER_FLAVOR_GROUPS
- `variantsJson` String
- `basesJson` String
- `composition` String
- `technology` String
- `cardJson` String
- Уникальные индексы в БД: Filling_name_key
- Обращения приложения: **2** вызовов в 2 файлах
- Ключевые операции: findMany×1, findUnique×1

### CakeRequest · полей 28 · связей 1 · строк в БД 1

- `id` String PK · default=cuid()
- `buyerId` String
- `title` String
- `productType` String
- `occasion` String
- `eventDate` DateTime
- `guests` Int
- `tiers` Int
- `shape` String
- `baseFlavor` String
- `filling` String
- `coating` String
- `palette` String
- `inscription` String
- `decorationsJson` String
- `allergies` String
- `budgetMinKopecks` Int
- `budgetMaxKopecks` Int
- `estimateKopecks` Int
- `quantity` Int
- `city` String
- `address` String
- `deliveryType` String default="DELIVERY"
- `referencesJson` String
- `comment` String
- `status` String default="SENT"
- `createdAt` DateTime default=now()
- `updatedAt` DateTime @upd
- `buyer` → **User** (buyerId ↔ id) onDelete=Cascade
- @@INDEX (buyerId)
- Обращения приложения: **11** вызовов в 6 файлах
- Ключевые операции: findUnique×6, update×3, create×1, findMany×1

### RequestOffer · полей 9 · связей 2 · строк в БД 2

- `id` String PK · default=cuid()
- `requestId` String
- `confectionerId` String
- `priceKopecks` Int
- `message` String
- `terms` String
- `validUntil` DateTime
- `status` String default="SENT"
- `createdAt` DateTime default=now()
- `request` → **CakeRequest** (requestId ↔ id) onDelete=Cascade
- `confectioner` → **User** (confectionerId ↔ id) onDelete=restrict
- @@INDEX (requestId)
- @@INDEX (confectionerId)
- Обращения приложения: **8** вызовов в 3 файлах
- Ключевые операции: update×4, createMany×1, findUnique×1, findFirst×1, create×1

### Message · полей 9 · связей 3 · строк в БД 2

- `id` String PK · default=cuid()
- `senderId` String
- `requestId` String
- `orderId` String
- `text` String
- `isSystem` Boolean default=false
- `mediaUrl` String
- `readAt` DateTime
- `createdAt` DateTime default=now()
- `sender` → **User** (senderId ↔ id) onDelete=restrict
- `request` → **CakeRequest** (requestId ↔ id) onDelete=Cascade
- `order` → **Order** (orderId ↔ id) onDelete=Cascade
- @@INDEX (requestId)
- @@INDEX (orderId)
- Обращения приложения: **5** вызовов в 3 файлах
- Ключевые операции: create×2, count×1, findMany×1, updateMany×1

### Review · полей 13 · связей 3 · строк в БД 0

- `id` String PK · default=cuid()
- `orderId` String UNIQUE
- `productId` String
- `confectionerId` String
- `buyerId` String
- `taste` Int
- `look` Int
- `accuracy` Int
- `communication` Int
- `timing` Int
- `deliveryScore` Int
- `comment` String
- `createdAt` DateTime default=now()
- `order` → **Order** (orderId ↔ id) onDelete=Cascade
- `product` → **Product** (productId ↔ id) onDelete=restrict
- `buyer` → **User** (buyerId ↔ id) onDelete=restrict
- Уникальные индексы в БД: Review_orderId_key
- Обращения приложения: **5** вызовов в 2 файлах
- Ключевые операции: aggregate×2, findMany×1, findUnique×1, create×1

### Favorite · полей 4 · связей 2 · строк в БД 0

- `id` String PK · default=cuid()
- `userId` String
- `productId` String
- `createdAt` DateTime default=now()
- `user` → **User** (userId ↔ id) onDelete=Cascade
- `product` → **Product** (productId ↔ id) onDelete=Cascade
- @@UNIQUE (userId, productId)
- Уникальные индексы в БД: Favorite_userId_productId_key
- Обращения приложения: **4** вызовов в 1 файлах
- Ключевые операции: findMany×1, findUnique×1, delete×1, create×1

### OrderMedia · полей 7 · связей 2 · строк в БД 0

- `id` String PK · default=cuid()
- `orderId` String
- `kind` String default="FINAL_PRODUCT"
- `url` String
- `caption` String
- `authorId` String
- `createdAt` DateTime default=now()
- `order` → **Order** (orderId ↔ id) onDelete=Cascade
- `author` → **User** (authorId ↔ id) onDelete=restrict
- @@INDEX (orderId)
- Обращения приложения: **2** вызовов в 1 файлах
- Ключевые операции: findMany×1, create×1

### Dispute · полей 11 · связей 2 · строк в БД 0

- `id` String PK · default=cuid()
- `orderId` String UNIQUE
- `openedById` String
- `subject` String
- `description` String
- `amountAtRiskKopecks` Int
- `status` String default="OPEN"
- `resolution` String
- `resolvedAt` DateTime
- `createdAt` DateTime default=now()
- `updatedAt` DateTime @upd
- `order` → **Order** (orderId ↔ id) onDelete=Cascade
- `openedBy` → **User** (openedById ↔ id) onDelete=restrict
- Уникальные индексы в БД: Dispute_orderId_key
- Обращения приложения: **4** вызовов в 3 файлах
- Ключевые операции: count×1, findMany×1, create×1, update×1

### DisputeEvent · полей 5 · связей 1 · строк в БД 0

- `id` String PK · default=cuid()
- `disputeId` String
- `actorRole` String
- `message` String
- `createdAt` DateTime default=now()
- `dispute` → **Dispute** (disputeId ↔ id) onDelete=Cascade
- @@INDEX (disputeId)
- Обращения приложения: **2** вызовов в 1 файлах
- Ключевые операции: create×2

### Payout · полей 9 · связей 1 · строк в БД 0

- `id` String PK · default=cuid()
- `confectionerId` String
- `amountKopecks` Int
- `status` String default="REQUESTED"
- `method` String default="BANK_CARD"
- `destination` String
- `idempotencyKey` String UNIQUE
- `processedAt` DateTime
- `createdAt` DateTime default=now()
- `confectioner` → **User** (confectionerId ↔ id) onDelete=restrict
- @@INDEX (confectionerId)
- Уникальные индексы в БД: Payout_idempotencyKey_key
- Обращения приложения: **6** вызовов в 2 файлах
- Ключевые операции: findUnique×2, findMany×1, create×1, update×1, groupBy×1

### FinancialTransaction · полей 8 · связей 1 · строк в БД 9

- `id` String PK · default=cuid()
- `businessType` String
- `businessId` String
- `status` String default="COMPLETED"
- `currency` String default="RUB"
- `idempotencyKey` String UNIQUE
- `actorId` String
- `metadata` String
- `actor` → **User** (actorId ↔ id) onDelete=restrict
- Уникальные индексы в БД: FinancialTransaction_idempotencyKey_key
- Обращения приложения: **5** вызовов в 4 файлах
- Ключевые операции: findFirst×2, findUnique×1, create×1, findMany×1

### FinancialLedgerEntry · полей 9 · связей 1 · строк в БД 36

- `id` String PK · default=cuid()
- `transactionId` String
- `accountCode` String
- `direction` String
- `amountKopecks` Int
- `currency` String default="RUB"
- `orderId` String
- `payoutId` String
- `createdAt` DateTime default=now()
- `transaction` → **FinancialTransaction** (transactionId ↔ id) onDelete=Cascade
- @@INDEX (transactionId)
- Обращения приложения: **1** вызовов в 1 файлах
- Ключевые операции: groupBy×1

### Notification · полей 7 · связей 1 · строк в БД 92

- `id` String PK · default=cuid()
- `userId` String
- `title` String
- `text` String
- `link` String
- `read` Boolean default=false
- `createdAt` DateTime default=now()
- `user` → **User** (userId ↔ id) onDelete=Cascade
- Обращения приложения: **10** вызовов в 5 файлах
- Ключевые операции: count×3, create×2, findFirst×1, findMany×1, updateMany×1, findUnique×1, update×1

### PromoCode · полей 11 · связей 0 · строк в БД 0

- `id` String PK · default=cuid()
- `code` String UNIQUE
- `discountType` String
- `discountValue` Int
- `maxUses` Int default=0
- `usedCount` Int default=0
- `startsAt` DateTime
- `expiresAt` DateTime
- `platformShare` Float default=0.5
- `isActive` Boolean default=true
- `createdAt` DateTime default=now()
- Уникальные индексы в БД: PromoCode_code_key
- Обращения приложения: **1** вызовов в 1 файлах
- Ключевые операции: updateMany×1

### GiftCertificate · полей 8 · связей 0 · строк в БД 0

- `id` String PK · default=cuid()
- `code` String UNIQUE
- `nominalKopecks` Int
- `balanceKopecks` Int
- `purchasedById` String
- `activatedAt` DateTime
- `expiresAt` DateTime
- `createdAt` DateTime default=now()
- Уникальные индексы в БД: GiftCertificate_code_key
- Обращения приложения: **2** вызовов в 1 файлах
- Ключевые операции: findMany×1, update×1

### Referral · полей 6 · связей 0 · строк в БД 0

- `id` String PK · default=cuid()
- `referrerId` String
- `refereeId` String UNIQUE
- `bonusKopecks` Int default=0
- `status` String default="PENDING"
- `createdAt` DateTime default=now()
- Уникальные индексы в БД: Referral_refereeId_key
- Обращения приложения: **0** вызовов в 0 файлах

## Перечисления (enum)


## Триггеры (фактическая БД)

Триггеров нет: инварианты (CAS-переходы статусов, идемпотентность проводок, дедуп событий) удерживают транзакции приложения и уникальные индексы. На PostgreSQL-проде рекомендуется часть из них перенести в EXCLUSION-констрейнты и триггеры (см. db-canonical-model.md).
