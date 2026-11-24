# NAT Gateway Traffic Diagnosis - Started Tue Nov 24 07:26:06 UTC 2026

## What's running
- VNet flow logs: kinn-vnet-flowlog-24h (region centralindia, target kinn-vnet)
- Metrics diagnostic: natgw-24h-diag on kinn-natgw
- Storage sink: kinntegrakycarchive (container: insights-logs-flowlogflowevent & natgw-diag)

## Retention
- Flow logs: 7 days in blob (short-lived)
- Metrics: no retention policy; written to blob and live metrics

## TURN OFF after 24h (to stop paying)
az network watcher flow-log delete --location centralindia --name kinn-vnet-flowlog-24h --resource-group NetworkWatcherRG
NATGW_ID=$(az network nat gateway show -g DefaultResourceGroup-null -n kinn-natgw --query id -o tsv)
az monitor diagnostic-settings delete --name natgw-24h-diag --resource "$NATGW_ID"

## Review command (next session)
az storage blob list --account-name kinntegrakycarchive --container-name insights-logs-flowlogflowevent --auth-mode login --query "[].{name:name, size:properties.contentLength}" -o table | head -20
