from flask import Flask, render_template, jsonify, request
import urllib.request
import xml.etree.ElementTree as ET
import re
import time
from datetime import datetime

app = Flask(__name__)

# In-memory cache
cache = {
    "data": None,
    "last_updated": None
}
CACHE_EXPIRY_SECONDS = 300  # 5 minutes

def fetch_and_parse_feed():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    req = urllib.request.Request(
        url, 
        headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
    )
    with urllib.request.urlopen(req) as response:
        xml_data = response.read()
    
    # Parse XML
    root = ET.fromstring(xml_data)
    
    # Atom namespace
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    
    # Track unique IDs for frontend selection
    item_id_counter = 0
    
    for entry in root.findall('atom:entry', ns):
        title = entry.find('atom:title', ns).text  # e.g., "June 12, 2026"
        updated = entry.find('atom:updated', ns).text
        link_elem = entry.find('atom:link[@rel="alternate"]', ns)
        link = link_elem.attrib.get('href') if link_elem is not None else ""
        content_elem = entry.find('atom:content', ns)
        content_html = content_elem.text if content_elem is not None else ""
        
        updates = []
        if content_html:
            # Split using a case-insensitive regex for h3 tags
            parts = re.split(r'(?i)<h3>(.*?)</h3>', content_html)
            if len(parts) > 1:
                first_part = parts[0].strip()
                if first_part:
                    item_id_counter += 1
                    updates.append({
                        "id": f"item-{item_id_counter}",
                        "type": "General",
                        "content": first_part
                    })
                for i in range(1, len(parts), 2):
                    update_type = parts[i].strip()
                    update_content = parts[i+1].strip() if i+1 < len(parts) else ""
                    item_id_counter += 1
                    updates.append({
                        "id": f"item-{item_id_counter}",
                        "type": update_type,
                        "content": update_content
                    })
            else:
                item_id_counter += 1
                updates.append({
                    "id": f"item-{item_id_counter}",
                    "type": "General",
                    "content": content_html
                })
        else:
            item_id_counter += 1
            updates.append({
                "id": f"item-{item_id_counter}",
                "type": "General",
                "content": "No content description."
            })
            
        entries.append({
            "date": title,
            "updated": updated,
            "link": link,
            "updates": updates
        })
    return entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    now = time.time()
    
    # Serve from cache if available and not expired/forced
    if not force_refresh and cache["data"] is not None and cache["last_updated"] is not None:
        if now - cache["last_updated"] < CACHE_EXPIRY_SECONDS:
            return jsonify({
                "status": "success",
                "cached": True,
                "last_updated": datetime.fromtimestamp(cache["last_updated"]).strftime('%Y-%m-%d %H:%M:%S'),
                "data": cache["data"]
            })
            
    try:
        data = fetch_and_parse_feed()
        cache["data"] = data
        cache["last_updated"] = now
        return jsonify({
            "status": "success",
            "cached": False,
            "last_updated": datetime.fromtimestamp(now).strftime('%Y-%m-%d %H:%M:%S'),
            "data": data
        })
    except Exception as e:
        # Fallback to expired cache if fetch fails
        if cache["data"] is not None:
            return jsonify({
                "status": "partial_success",
                "message": f"Failed to refresh feed ({str(e)}). Serving stale cache.",
                "cached": True,
                "last_updated": datetime.fromtimestamp(cache["last_updated"]).strftime('%Y-%m-%d %H:%M:%S'),
                "data": cache["data"]
            })
        return jsonify({
            "status": "error",
            "message": f"Failed to retrieve release notes: {str(e)}"
        }), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)
