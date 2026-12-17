# AUTO_DEPLOY_SETUP: one-time owner steps

What it does: every night at 03:00 (Africa/Cairo) the production server looks at GitHub, picks the newest `main` commit whose `verify` run is green, and runs the same `deploy/release.sh` you used by hand. Production pulls. Nothing connects in. No SSH key, no secret in GitHub, no runner.

Protections that stay: backup, migration test on a copy, **EBS snapshot first (no snapshot, no deploy)**, health check, automatic rollback. A commit that fails is written to `.deploy/auto-failed` and is never tried again. `SKIP_SNAPSHOT` is never used; the script refuses to run if it is set.

Do this once. It takes about 20 minutes.

## 0. First, one manual release
The new scripts reach the server with the next release. Run the normal release from `DEPLOY.md` once (with your own snapshot). After it, `/opt/usam-new/deploy/auto-release.sh` exists and `https://kids.usamif.com/api/health` shows a `commit`.

## 1. Find the data volume id
1. Open the AWS console, then **EC2**, then **Instances**.
2. Click the instance named `New_kids`.
3. Click the **Storage** tab.
4. Copy the **Volume ID** of the root device. It looks like `vol-` and 17 letters and digits.
5. Note the **region** shown at the top right (for example `eu-central-1`) and your 12 digit **account id** (top right menu).

## 2. Make a policy that can only snapshot that volume
1. Open **IAM**, then **Policies**, then **Create policy**.
2. Click the **JSON** tab and paste this. Change the three values in capitals to what you noted in step 1: `REGION`, `ACCOUNT`, `VOLUME_ID`.
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "ec2:CreateSnapshot",
      "Resource": [
        "arn:aws:ec2:REGION:ACCOUNT:volume/VOLUME_ID",
        "arn:aws:ec2:REGION::snapshot/*"
      ]
    }
  ]
}
```
3. Click **Next**. Name it `usam-kids-create-snapshot`. Click **Create policy**.

## 3. Make a role and give it to the server
1. **IAM**, **Roles**, **Create role**.
2. Trusted entity: **AWS service**. Use case: **EC2**. Click **Next**.
3. Tick `usam-kids-create-snapshot`. Click **Next**. Name the role `usam-kids-server`. Click **Create role**.
4. Back in **EC2**, **Instances**, tick `New_kids`.
5. **Actions**, **Security**, **Modify IAM role**. Pick `usam-kids-server`. Click **Update IAM role**.

## 4. IMDSv2 only, hop limit 1
1. Still on the instance: **Actions**, **Instance settings**, **Modify instance metadata options**.
2. **Instance metadata service**: Enable. **IMDSv2**: Required.
3. **Metadata response hop limit**: `1`. (Containers on the server then cannot read the role. Only the host can.)
4. Click **Save**.

## 5. Check the server can take a snapshot (a test that changes nothing)
```bash
ssh ubuntu@ip-172-31-6-213
aws --version
```
If `aws` is missing: `sudo snap install aws-cli --classic`. Then run this with your volume id typed in place of the volume id you copied:
```bash
aws ec2 create-snapshot --volume-id vol-xxxxxxxxxxxxxxxxx --description "usam dry run" --dry-run
```
Good answer: `DryRunOperation ... Request would have succeeded`. If you see `UnauthorizedOperation`, step 2 or 3 is wrong.

## 6. Tell the service which volume (this file holds no secret)
```bash
sudo mkdir -p /etc/usam
sudo nano /etc/usam/auto-release.env
```
Put one line, with your volume id typed in. Save with Ctrl+O, Enter, Ctrl+X:
```
SNAPSHOT_VOLUME_ID=vol-xxxxxxxxxxxxxxxxx
```
Then:
```bash
sudo chmod 640 /etc/usam/auto-release.env
```

## 7. Dry run (nothing goes live)
```bash
cd /opt/usam-new
sudo env DRY_RUN=1 bash -c 'set -a; . /etc/usam/auto-release.env; set +a; deploy/auto-release.sh'
```
Good answers: `DRY RUN OK for <sha>`, or `skip: ... already live`. Read the log any time: `cat /opt/usam-new/.deploy/auto-release.log`.

## 8. Turn the timer on
```bash
sudo cp /opt/usam-new/deploy/usam-auto-release.service /opt/usam-new/deploy/usam-auto-release.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now usam-auto-release.timer
systemctl list-timers usam-auto-release.timer
```
The list must show the next run at 03:00 Cairo time.

## Check a deploy from outside
`https://kids.usamif.com/api/health` shows `"commit": "<sha>"`. After 03:00 it must equal the newest green `main` commit. The log on the server: `/opt/usam-new/.deploy/auto-release.log`. Snapshot ids: `/opt/usam-new/.deploy/snapshots.log`.

## Off switch (pick one)
- Stop for now: `sudo touch /opt/usam-new/.deploy/auto-release.off` (remove the file to start again).
- Stop the timer: `sudo systemctl disable --now usam-auto-release.timer`.

## If a night goes wrong
- The release script puts the previous release back by itself. Check `https://kids.usamif.com/api/health` first.
- The failed commit is listed in `/opt/usam-new/.deploy/auto-failed`. It is not tried again. The next green commit is tried the next night.
- Manual undo: `cd /opt/usam-new && sudo deploy/deploy.sh rollback`. Data: restore the snapshot from `snapshots.log` in the EC2 console.

## Safe to know
- The service reads GitHub's public API without a token. If GitHub cannot be read, nothing is deployed.
- Feature flags are never turned on by a deploy. You turn each one on after checking the site.
- Remove everything: `sudo systemctl disable --now usam-auto-release.timer`, delete the two files in `/etc/systemd/system/`, then `sudo systemctl daemon-reload`.
