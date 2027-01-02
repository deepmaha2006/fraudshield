#!/bin/sh
# Start server with the recording environment. Used by: rust-anything app record
export DOTENV_PATH="$(dirname "$0")/../.env.record"
exec node "$(dirname "$0")/../server.js"
