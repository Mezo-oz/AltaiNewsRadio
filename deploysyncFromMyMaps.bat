@echo off
title Deploy syncFromMyMaps
echo ==============================
echo 🚀 Deploying syncFromMyMaps...
echo ==============================

gcloud functions deploy syncFromMyMaps --gen2 --region=us-central1 --runtime=nodejs22 --trigger-http --entry-point=syncFromMyMaps --no-allow-unauthenticated

