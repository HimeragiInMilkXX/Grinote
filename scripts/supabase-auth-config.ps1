# Applies the Supabase Auth settings the account system needs (docs/account-system.md).
# Usage (PowerShell), with a personal access token from https://supabase.com/dashboard/account/tokens:
#   $env:SUPABASE_ACCESS_TOKEN = "sbp_..."   # never commit it
#   ./scripts/supabase-auth-config.ps1                       # dev (http://localhost:3000)
#   ./scripts/supabase-auth-config.ps1 -SiteUrl https://...  # another origin
#   ./scripts/supabase-auth-config.ps1 -SkipTemplates        # free plan without custom SMTP (templates are refused there)
# The free plan only allows template changes once custom SMTP is set up (Auth > SMTP Settings).
# Keep this file UTF-8 *with BOM*: Windows PowerShell 5.1 reads BOM-less files as ANSI and breaks the Japanese text.
# Google / X client ids and secrets are not set here: paste them in the dashboard (Auth > Providers).

param(
    [string]$ProjectRef = "kjlpoyddisxfdpdmweob",
    [string]$SiteUrl = "http://localhost:3000",
    [switch]$SkipTemplates
)

$ErrorActionPreference = "Stop"
if (-not $env:SUPABASE_ACCESS_TOKEN) { throw "Set `$env:SUPABASE_ACCESS_TOKEN first." }

function Mail([string]$title, [string]$body, [string]$button, [string]$type) {
    $link = "{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=$type"
    return @"
<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px">
  <h2 style="margin:0 0 16px">$title</h2>
  <p style="line-height:1.6">$body</p>
  <p style="margin:24px 0"><a href="$link" style="background:#111;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">$button</a></p>
  <p style="color:#888;font-size:12px">このメールに心当たりがない場合は、何もせずに破棄してください。</p>
</div>
"@
}

$config = @{
    site_url = $SiteUrl
    uri_allow_list = "$SiteUrl/**"
    mailer_autoconfirm = $false
    mailer_allow_unverified_email_sign_ins = $true
    mailer_secure_email_change_enabled = $true
    security_manual_linking_enabled = $true
}

$templates = @{

    mailer_subjects_confirmation = "【Grinote】メールアドレスの確認"
    mailer_templates_confirmation_content = (Mail "メールアドレスの確認" "Grinoteへの登録ありがとうございます。下のボタンからメールアドレスを確認して、登録を完了してください。" "メールアドレスを確認する" "email")

    mailer_subjects_recovery = "【Grinote】パスワードの再設定"
    mailer_templates_recovery_content = (Mail "パスワードの再設定" "パスワード再設定のリクエストを受け付けました。下のボタンから新しいパスワードを設定してください（パスワードの変更は7日に1回までです）。" "パスワードを再設定する" "recovery")

    mailer_subjects_email_change = "【Grinote】メールアドレス変更の確認"
    mailer_templates_email_change_content = (Mail "メールアドレス変更の確認" "{{ .Email }} から {{ .NewEmail }} への変更リクエストを受け付けました。下のボタンから変更を確認してください。" "変更を確認する" "email_change")
}

if (-not $SkipTemplates) { foreach ($k in $templates.Keys) { $config[$k] = $templates[$k] } }
$body = $config | ConvertTo-Json -Depth 4

Invoke-RestMethod -Method Patch `
    -Uri "https://api.supabase.com/v1/projects/$ProjectRef/config/auth" `
    -Headers @{ Authorization = "Bearer $env:SUPABASE_ACCESS_TOKEN"; "Content-Type" = "application/json" } `
    -Body ([System.Text.Encoding]::UTF8.GetBytes($body)) | Out-Null

Write-Host "Auth config updated for $SiteUrl$(if ($SkipTemplates) { ' (templates skipped)' })"
