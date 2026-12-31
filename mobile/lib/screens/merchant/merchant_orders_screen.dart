import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/theme.dart';
import '../../l10n/app_localizations.dart';
import '../../models/models.dart';
import '../../providers/providers.dart';
import '../../services/api_service.dart';
import '../../widgets/common_widgets.dart';

/// Merchant order queue. Every mutation (accept / partial-accept / reject /
/// status transition) is wrapped in try/catch with a confirmation step and a
/// per-order busy flag so failures surface instead of failing silently (§27).
class MerchantOrdersScreen extends ConsumerStatefulWidget {
  const MerchantOrdersScreen({super.key});
  @override
  ConsumerState<MerchantOrdersScreen> createState() =>
      _MerchantOrdersScreenState();
}

class _MerchantOrdersScreenState extends ConsumerState<MerchantOrdersScreen> {
  /// Id of the order whose action is in flight; disables its buttons and shows
  /// a spinner so a merchant cannot double-submit.
  String? _busyOrderId;

  ApiService get _api => ref.read(apiServiceProvider);

  void _snack(String message, Color color) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message), backgroundColor: color));
  }

  /// Runs a merchant action with busy-state + error handling + refresh.
  Future<void> _run(String orderId, Future<void> Function() action,
      {String? success, String requiredPermission = 'merchant:orders:write'}) async {
    if (ref.read(profileProvider).valueOrNull?.hasPermission(requiredPermission) != true) return;
    setState(() => _busyOrderId = orderId);
    try {
      await action();
      ref.invalidate(merchantOrdersProvider);
      if (success != null) _snack(success, TaifTokens.ok);
    } catch (e) {
      _snack(ApiService.errorMessage(e), TaifTokens.err);
    } finally {
      if (mounted) setState(() => _busyOrderId = null);
    }
  }

  Future<void> _accept(SubOrder o) async {
    final ok = await _confirm(
      title: AppLocalizations.of(context).acceptOrder,
      message:
          AppLocalizations.of(context).acceptOrderConfirmation(o.id.substring(0, 8), formatMinor(o.totalMinor, o.currency)),
      confirmLabel: AppLocalizations.of(context).accept,
      confirmColor: TaifTokens.ok,
    );
    if (ok != true) return;
    await _run(o.id, () => _api.acceptOrder(o.id), success: AppLocalizations.of(context).orderAccepted);
  }

  Future<void> _reject(SubOrder o) async {
    final reasonCtrl = TextEditingController(text: AppLocalizations.of(context).defaultRejectionReason);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(AppLocalizations.of(ctx).rejectOrderTitle(o.id.substring(0, 8))),
        content: TextField(
          controller: reasonCtrl,
          maxLines: 2,
          decoration: InputDecoration(
              labelText: AppLocalizations.of(ctx).rejectionReasonRequired,
              alignLabelWithHint: true,
              border: OutlineInputBorder()),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: Text(AppLocalizations.of(ctx).cancel)),
          ElevatedButton(
              onPressed: () => Navigator.pop(ctx, true),
              style: ElevatedButton.styleFrom(backgroundColor: TaifTokens.err),
              child: Text(AppLocalizations.of(ctx).reject)),
        ],
      ),
    );
    final reason = reasonCtrl.text.trim();
    reasonCtrl.dispose();
    if (ok != true) return;
    if (reason.isEmpty) {
      _snack(AppLocalizations.of(context).rejectionReasonRequiredMessage, TaifTokens.err);
      return;
    }
    await _run(o.id, () => _api.rejectOrder(o.id, reason),
        success: AppLocalizations.of(context).orderRejected);
  }

  /// Partial acceptance (§27). The list endpoint ships no lines, so fetch the
  /// full order first, let the merchant confirm a quantity per line (default =
  /// ordered), then post `{itemId, qtyConfirmed}` confirmations.
  Future<void> _partialAccept(SubOrder o) async {
    if (ref.read(profileProvider).valueOrNull?.hasPermission('merchant:orders:write') != true) return;
    setState(() => _busyOrderId = o.id);
    List<OrderItem> items;
    try {
      items = (await _api.fetchOrder(o.id)).items;
    } catch (e) {
      if (mounted) setState(() => _busyOrderId = null);
      _snack(ApiService.errorMessage(e), TaifTokens.err);
      return;
    }
    if (!mounted) return;
    setState(() => _busyOrderId = null);
    if (items.isEmpty) {
      _snack(AppLocalizations.of(context).orderHasNoItems, TaifTokens.err);
      return;
    }

    final controllers = <String, TextEditingController>{
      for (final it in items)
        it.id: TextEditingController(text: '${it.qtyConfirmed ?? it.quantity}')
    };
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(AppLocalizations.of(ctx).partialAcceptTitle(o.id.substring(0, 8))),
        content: SizedBox(
          width: double.maxFinite,
          child: ListView(
            shrinkWrap: true,
            children: [
              Text(AppLocalizations.of(ctx).confirmFulfillableQuantity,
                  style: TextStyle(color: TaifTokens.muted, fontSize: 12)),
              const SizedBox(height: 12),
              ...items.map((it) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Row(children: [
                      Expanded(
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(it.title.isEmpty ? it.sku : it.title,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                      fontWeight: FontWeight.w600,
                                      fontSize: 13)),
                              Text(AppLocalizations.of(ctx).orderedQuantitySku('${it.quantity}', it.sku),
                                  style: const TextStyle(
                                      color: TaifTokens.muted, fontSize: 11)),
                            ]),
                      ),
                      const SizedBox(width: 12),
                      SizedBox(
                        width: 72,
                        child: TextField(
                          controller: controllers[it.id],
                          keyboardType: TextInputType.number,
                          textAlign: TextAlign.center,
                          decoration: const InputDecoration(
                              isDense: true, border: OutlineInputBorder()),
                        ),
                      ),
                    ]),
                  )),
            ],
          ),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: Text(AppLocalizations.of(ctx).cancel)),
          ElevatedButton(
              onPressed: () => Navigator.pop(ctx, true),
              style: ElevatedButton.styleFrom(backgroundColor: TaifTokens.ok),
              child: Text(AppLocalizations.of(ctx).confirm)),
        ],
      ),
    );

    // Parse + clamp quantities before submitting.
    final confirmations = <Map<String, dynamic>>[];
    for (final it in items) {
      final raw = int.tryParse(controllers[it.id]!.text.trim());
      controllers[it.id]!.dispose();
      if (raw == null) continue;
      final qty = raw.clamp(0, it.quantity);
      confirmations.add({'itemId': it.id, 'qtyConfirmed': qty});
    }
    if (confirmed != true) return;
    if (confirmations.isEmpty) {
      _snack(AppLocalizations.of(context).enterValidQuantity, TaifTokens.err);
      return;
    }
    await _run(o.id, () => _api.partialAccept(o.id, confirmations),
        success: AppLocalizations.of(context).orderPartiallyAccepted);
  }

  Future<bool?> _confirm({
    required String title,
    required String message,
    required String confirmLabel,
    Color confirmColor = TaifTokens.brandPrimary,
  }) =>
      showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text(title),
          content: Text(message),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(ctx, false),
                child: Text(AppLocalizations.of(ctx).cancel)),
            ElevatedButton(
                onPressed: () => Navigator.pop(ctx, true),
                style: ElevatedButton.styleFrom(backgroundColor: confirmColor),
                child: Text(confirmLabel)),
          ],
        ),
      );

  Future<void> _transition(SubOrder o, String next) async {
    await _run(o.id, () => _api.transitionStatus(o.id, next),
        success: AppLocalizations.of(context).orderMovedTo(_statusLabel(context, next)));
  }

  /// M7.1: Dedicated fulfillment actions for merchant.
  Future<void> _prepare(SubOrder o) async {
    await _run(o.id, () => _api.prepareOrder(o.id),
        success: AppLocalizations.of(context).orderMarkedPreparing);
  }

  Future<void> _ready(SubOrder o) async {
    await _run(o.id, () => _api.readyOrder(o.id),
        success: AppLocalizations.of(context).orderMarkedReady);
  }

  Future<void> _assignDriver(SubOrder o) async {
    if (ref.read(profileProvider).valueOrNull?.hasPermission('fulfillment:shipments:assign') != true) return;
    final driverCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(AppLocalizations.of(ctx).assignDriverTitle(o.id.substring(0, 8))),
        content: TextField(
          controller: driverCtrl,
          decoration: InputDecoration(
            labelText: AppLocalizations.of(ctx).driverUserIdRequired,
            hintText: AppLocalizations.of(ctx).enterDriverUserId,
            border: OutlineInputBorder(),
          ),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: Text(AppLocalizations.of(ctx).cancel)),
          ElevatedButton(
              onPressed: () => Navigator.pop(ctx, true),
              style: ElevatedButton.styleFrom(backgroundColor: TaifTokens.ok),
              child: Text(AppLocalizations.of(ctx).assign)),
        ],
      ),
    );
    final driverId = driverCtrl.text.trim();
    driverCtrl.dispose();
    if (ok != true || driverId.isEmpty) return;
    await _run(o.id, () => _api.assignDriver(o.id, driverId),
        success: AppLocalizations.of(context).driverAssigned, requiredPermission: 'fulfillment:shipments:assign');
  }

  Future<void> _refreshOrders() async {
    try {
      await ref.refresh(activeStoreProvider.future).then<void>((_) {});
    } catch (_) {
      // Keep the last successful store/order context; the provider exposes the
      // read failure without replacing previously loaded rows.
      return;
    }
    try {
      // The order provider depends on activeStoreProvider and is recomputed by
      // that refresh. Await the resulting read instead of issuing a duplicate.
      await ref.read(merchantOrdersProvider.future);
    } catch (_) {
      // The AsyncValue below retains the last successful order queue.
    }
  }

  @override
  Widget build(BuildContext context) {
    final orders = ref.watch(merchantOrdersProvider);
    final profile = ref.watch(profileProvider).valueOrNull;
    final canWrite = profile?.hasPermission('merchant:orders:write') ?? false;
    final canAssignDriver = profile?.hasPermission('fulfillment:shipments:assign') ?? false;
    return Scaffold(
      appBar: AppBar(
        title: Text(AppLocalizations.of(context).merchantOrdersTitle),
        actions: [
          IconButton(
            tooltip: AppLocalizations.of(context).refreshOrders,
            icon: const Icon(Icons.refresh),
            onPressed: _refreshOrders,
          ),
        ],
      ),
      body: orders.when(
        skipLoadingOnRefresh: true,

        skipLoadingOnReload: true,
        skipError: true,
        data: (list) {
          final pending = list
              .where((o) =>
                  o.status == 'SUBMITTED' ||
                  o.status == 'PENDING_CONFIRMATION')
              .toList();
          final active = list
              .where((o) => ![
                    'SUBMITTED',
                    'PENDING_CONFIRMATION',
                    'COMPLETED',
                    'CANCELLED',
                    'REJECTED'
                  ].contains(o.status))
              .toList();
          final done = list
              .where((o) =>
                  ['COMPLETED', 'CANCELLED', 'REJECTED'].contains(o.status))
              .toList();

          final content = RefreshIndicator(
            onRefresh: _refreshOrders,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              children: list.isEmpty
                  ? [
                      SizedBox(
                        height: 280,
                        child: EmptyState(
                          title: AppLocalizations.of(context).noOrders,
                          description: AppLocalizations.of(context).buyerOrdersAppearHere,
                          icon: Icons.receipt_long_outlined,
                        ),
                      ),
                    ]
                  : [
                      if (pending.isNotEmpty) ...[
                        _section(AppLocalizations.of(context).pendingOrders(pending.length), TaifTokens.warn),
                        ...pending.map((order) => _pendingCard(order, canWrite)),
                      ],
                      if (active.isNotEmpty) ...[
                        _section(AppLocalizations.of(context).activeOrders(active.length), TaifTokens.info),
                        ...active.map((order) => _activeCard(order, canWrite, canAssignDriver)),
                      ],
                      if (done.isNotEmpty) ...[
                        _section(AppLocalizations.of(context).completedOrders(done.length), TaifTokens.muted),
                        ...done.map(_doneCard),
                      ],
                    ],
            ),
          );

          if (!orders.isRefreshing && !orders.hasError) return content;
          return Column(
            children: [
              if (orders.isRefreshing)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                  child: Row(
                    children: [
                      SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      ),
                      SizedBox(width: 8),
                      Text(
                        AppLocalizations.of(context).refreshingOrders,
                        style: TextStyle(
                          fontSize: 12,
                          color: TaifTokens.muted,
                        ),
                      ),
                    ],
                  ),
                ),
              if (orders.hasError)
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                  child: Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: TaifTokens.err.withValues(alpha: 0.06),
                      border: Border.all(
                        color: TaifTokens.err.withValues(alpha: 0.3),
                      ),
                      borderRadius: BorderRadius.circular(TaifTokens.radiusMd),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            AppLocalizations.of(context).ordersRefreshFailed(ApiService.errorMessage(orders.error!)),
                            style: const TextStyle(
                              fontSize: 12,
                              color: TaifTokens.err,
                            ),
                          ),
                        ),
                        TextButton(
                          onPressed: _refreshOrders,
                          child: Text(AppLocalizations.of(context).retry),
                        ),
                      ],
                    ),
                  ),
                ),
              Expanded(child: content),
            ],
          );
        },
        loading: () => const LoadingSpinner(),
        error: (e, _) => EmptyState(
          title: AppLocalizations.of(context).couldNotLoadOrders,
          description: ApiService.errorMessage(e),
          actionLabel: AppLocalizations.of(context).retryOrders,
          onAction: _refreshOrders,
        ),
      ),
    );
  }

  String _statusLabel(BuildContext context, String status) {
    final l10n = AppLocalizations.of(context);
    return switch (status) {
      'SUBMITTED' => l10n.orderStatusSubmitted,
      'PENDING_CONFIRMATION' => l10n.orderStatusPendingConfirmation,
      'ACCEPTED' => l10n.orderStatusAccepted,
      'PARTIALLY_ACCEPTED' => l10n.orderStatusPartiallyAccepted,
      'PREPARING' => l10n.orderStatusPreparing,
      'READY' => l10n.orderStatusReady,
      'ASSIGNED' => l10n.orderStatusAssigned,
      'PICKED_UP' => l10n.orderStatusPickedUp,
      'OUT_FOR_DELIVERY' => l10n.orderStatusOutForDelivery,
      'DELIVERED' => l10n.orderStatusDelivered,
      'COMPLETED' => l10n.orderStatusCompleted,
      'CANCELLED' => l10n.orderStatusCancelled,
      'REJECTED' => l10n.orderStatusRejected,
      'DISPUTED' => l10n.orderStatusDisputed,
      _ => status.replaceAll('_', ' '),
    };
  }

  Widget _section(String title, Color color) => Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
      child: Text(title,
          style: TextStyle(
              fontWeight: FontWeight.w600, color: color, fontSize: 14)));

  Widget _pendingCard(SubOrder o, bool canWrite) {
    final busy = _busyOrderId == o.id;
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(AppLocalizations.of(context).orderNumber(o.id.substring(0, 8)),
              style:
                  const TextStyle(fontWeight: FontWeight.w600, fontSize: 15)),
          const SizedBox(height: 4),
          // A5-16: the list endpoint returns orders without their lines, so the
          // count comes from the server; `items.length` was always 0 here.
          Text(
              AppLocalizations.of(context).orderTotalAndItemCount(formatMinor(o.totalMinor, o.currency), o.itemCount),
              style: const TextStyle(color: TaifTokens.muted, fontSize: 13)),
          const SizedBox(height: 12),
          if (canWrite) Row(children: [
            Expanded(
              child: ElevatedButton.icon(
                onPressed: busy ? null : () => _accept(o),
                style: ElevatedButton.styleFrom(backgroundColor: TaifTokens.ok),
                icon: _busyIcon(busy, Icons.check, Colors.white),
                label: Text(AppLocalizations.of(context).accept, style: const TextStyle(fontSize: 12)), 
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: OutlinedButton.icon(
                onPressed: busy ? null : () => _partialAccept(o),
                style: OutlinedButton.styleFrom(
                    foregroundColor: TaifTokens.brandPrimary),
                icon: const Icon(Icons.playlist_add_check, size: 16),
                label: Text(AppLocalizations.of(context).partialAccept, style: const TextStyle(fontSize: 12)), 
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: OutlinedButton.icon(
                onPressed: busy ? null : () => _reject(o),
                style:
                    OutlinedButton.styleFrom(foregroundColor: TaifTokens.err),
                icon: const Icon(Icons.close, size: 16),
                label: Text(AppLocalizations.of(context).reject, style: const TextStyle(fontSize: 12)), 
              ),
            ),
          ]),
          if (!canWrite) Text(AppLocalizations.of(context).readOnlyOrderPermission, style: TextStyle(color: TaifTokens.muted, fontSize: 12)),
        ]),
      ),
    );
  }

  Widget _busyIcon(bool busy, IconData icon, Color color) => busy
      ? const SizedBox(
          width: 14,
          height: 14,
          child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
      : Icon(icon, size: 16, color: color);

  Widget _activeCard(SubOrder o, bool canWrite, bool canAssignDriver) {
    final busy = _busyOrderId == o.id;
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Text(AppLocalizations.of(context).orderNumber(o.id.substring(0, 8)),
                style: const TextStyle(fontWeight: FontWeight.w600)),
            const Spacer(),
            StatusBadge(o.status, label: _statusLabel(context, o.status)), 
          ]),
          const SizedBox(height: 4),
          Text(
              AppLocalizations.of(context).orderTotalAndItemCount(formatMinor(o.totalMinor, o.currency), o.itemCount),
              style: const TextStyle(color: TaifTokens.muted, fontSize: 13)),
          const SizedBox(height: 12),
          // M7.1: fulfillment-specific actions per status.
          _fulfillmentActions(o, busy, canWrite, canAssignDriver),
        ]),
      ),
    );
  }

  /// M7.1: Merchant fulfillment action buttons based on order status.
  /// Merchant can: Prepare (ACCEPTED→PREPARING), Ready (PREPARING→READY),
  /// Assign Driver (READY→ASSIGNED). Driver-only actions are NOT exposed here.
  Widget _fulfillmentActions(SubOrder o, bool busy, bool canWrite, bool canAssignDriver) {
    switch (o.status) {
      case 'ACCEPTED':
      case 'PARTIALLY_ACCEPTED':
        if (!canWrite) return Text(AppLocalizations.of(context).readOnlyOrderPermission, style: TextStyle(color: TaifTokens.muted, fontSize: 12));
        return SizedBox(
          width: double.infinity,
          child: ElevatedButton.icon(
            onPressed: busy ? null : () => _prepare(o),
            style: ElevatedButton.styleFrom(backgroundColor: TaifTokens.ok),
            icon: _busyIcon(busy, Icons.restaurant, Colors.white),
            label: Text(AppLocalizations.of(context).prepare),
          ),
        );
      case 'PREPARING':
        if (!canWrite) return Text(AppLocalizations.of(context).readOnlyOrderPermission, style: TextStyle(color: TaifTokens.muted, fontSize: 12));
        return SizedBox(
          width: double.infinity,
          child: ElevatedButton.icon(
            onPressed: busy ? null : () => _ready(o),
            style: ElevatedButton.styleFrom(backgroundColor: TaifTokens.ok),
            icon: _busyIcon(busy, Icons.check_circle_outline, Colors.white),
            label: Text(AppLocalizations.of(context).ready),
          ),
        );
      case 'READY':
        if (!canAssignDriver) return Text(AppLocalizations.of(context).driverAssignmentPermissionRequired, style: TextStyle(color: TaifTokens.muted, fontSize: 12));
        return SizedBox(
          width: double.infinity,
          child: ElevatedButton.icon(
            onPressed: busy ? null : () => _assignDriver(o),
            style: ElevatedButton.styleFrom(backgroundColor: TaifTokens.info),
            icon: _busyIcon(busy, Icons.local_shipping_outlined, Colors.white),
            label: Text(AppLocalizations.of(context).assignDriver),
          ),
        );
      case 'ASSIGNED':
        return Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Text(AppLocalizations.of(context).awaitingDriverPickup,
              style: TextStyle(color: TaifTokens.muted, fontSize: 13)),
        );
      case 'PICKED_UP':
      case 'OUT_FOR_DELIVERY':
        return Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Text(AppLocalizations.of(context).orderInTransit,
              style: TextStyle(color: TaifTokens.muted, fontSize: 13)),
        );
      default:
        // Fallback for any other active status — show generic transitions.
        if (!canWrite) return Text(AppLocalizations.of(context).readOnlyFulfillmentPermission, style: TextStyle(color: TaifTokens.muted, fontSize: 12));
        final next = _nextStatuses(o.status);
        if (next.isEmpty) return const SizedBox.shrink();
        return Row(children: [
          ...next.map((ns) => Padding(
              padding: const EdgeInsets.only(right: 8),
              child: ElevatedButton(
                  onPressed: busy ? null : () => _transition(o, ns),
                  style: ElevatedButton.styleFrom(
                      minimumSize: const Size(44, 36),
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 6)),
                  child: Text(_statusLabel(context, ns),
                      style: const TextStyle(fontSize: 11))))),
        ]);
    }
  }

  Widget _doneCard(SubOrder o) => Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      child: ListTile(
          title: Text(AppLocalizations.of(context).orderNumber(o.id.substring(0, 8)),
              style: const TextStyle(color: TaifTokens.muted)),
          trailing: StatusBadge(o.status, label: _statusLabel(context, o.status))));

  List<String> _nextStatuses(String s) => switch (s) {
        'ACCEPTED' || 'PARTIALLY_ACCEPTED' => ['PREPARING'],
        'PREPARING' => ['READY'],
        'READY' => ['OUT_FOR_DELIVERY', 'ASSIGNED', 'DELIVERED', 'CANCELLED'],
        'ASSIGNED' => ['PICKED_UP'],
        'PICKED_UP' => ['OUT_FOR_DELIVERY'],
        'OUT_FOR_DELIVERY' => ['DELIVERED'],
        'DELIVERED' => ['COMPLETED', 'DISPUTED'],
        _ => []
      };
}
