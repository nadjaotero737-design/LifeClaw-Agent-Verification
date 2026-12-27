function ConvertTo-CloudDsn([string]$InputText) {
    $value=$InputText.Trim()
    if (!$value) {throw 'Empty field. Paste the DSN using Ctrl+V.'}
    $match=[regex]::Matches($value,'https://[a-zA-Z0-9_-]+@o[0-9]+\.ingest(?:\.[a-z0-9-]+)?\.sentry\.io/[0-9]+(?=[/\s"'';,)]|$)')
    if ($match.Count -eq 1) {return $match[0].Value}
    if ($match.Count -gt 1) {throw 'Multiple DSNs. Paste only one Client Key (DSN).'}
    if ($value -notmatch 'https://') {throw 'Missing HTTPS address. Copy the full DSN, not a key or token.'}
    if ($value -notmatch '@') {throw 'Missing @. This looks like a page link. Use Settings > Projects > Client Keys (DSN) > Copy DSN.'}
    if ($value -notmatch '\.sentry\.io/') {throw 'Unexpected host. Only Sentry Cloud is supported.'}
    throw 'Check the DSN address and numeric project ID. Do not send this value in chat.'
}
if ($ValidateOnly) {return}
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$form=New-Object Windows.Forms.Form
$form.Text='LifeClaw | Private Sentry setup'
$form.ClientSize=New-Object Drawing.Size(570,208)
$form.StartPosition='CenterScreen'
$form.TopMost=$true
$form.Font=New-Object Drawing.Font('Segoe UI',10)
$info=New-Object Windows.Forms.Label
$info.SetBounds(18,16,534,48)
$info.Text="Paste the full Client DSN with Ctrl+V. The field is masked. Only the DSN will be saved in .local. This window sends nothing."
$box=New-Object Windows.Forms.TextBox
$box.SetBounds(18,70,534,32)
$box.MaxLength=4096
$box.UseSystemPasswordChar=$true
$save=New-Object Windows.Forms.Button
$save.SetBounds(18,110,150,34)
$save.Text='Save privately'
$status=New-Object Windows.Forms.Label
$status.SetBounds(18,151,534,52)
$form.Controls.AddRange(@($info,$box,$save,$status))
$form.AcceptButton=$save
$save.Add_Click({
    try {$dsn=ConvertTo-CloudDsn $box.Text} catch {$status.Text=$_.Exception.Message;return}
    try {
        $p=Join-Path $PWD '.local\sentry-dsn.txt'
        [IO.Directory]::CreateDirectory((Split-Path $p))|Out-Null
        if(Test-Path -LiteralPath $p){$status.Text='Existing file preserved.';return}
        [IO.File]::WriteAllText($p,$dsn,[Text.UTF8Encoding]::new($false))
        $box.Clear()
        $save.Enabled=$false
        $status.Text='Saved privately. You can close this window.'
    } catch {$status.Text='Could not write inside the project directory.'}
})
[void]$form.ShowDialog()
$form.Dispose()
