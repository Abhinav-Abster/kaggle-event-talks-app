import os
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# Simple in-memory cache
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_DURATION_SECS = 3600 # Cache for 1 hour by default

def clean_html_content(content):
    """
    Cleans up the parsed HTML snippet.
    Removes leading/trailing whitespaces, ensures links open in a new tab,
    and strips empty tags.
    """
    if not content:
        return ""
    
    # Strip leading/trailing whitespaces and empty lines
    content = content.strip()
    
    # Ensure links open in a new tab for better UX
    content = re.sub(r'<a href=', '<a target="_blank" rel="noopener noreferrer" href=', content)
    
    return content

def parse_feed():
    """
    Downloads and parses the BigQuery release notes Atom feed.
    Splits each daily entry into individual, granular updates.
    """
    req = urllib.request.Request(FEED_URL, headers={'User-Agent': 'BigQueryReleaseRadar/1.0'})
    with urllib.request.urlopen(req) as response:
        xml_data = response.read()

    # Atom feed namespace
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    root = ET.fromstring(xml_data)

    parsed_entries = []
    
    # Stat counters
    stats = {
        "Feature": 0,
        "Issue": 0,
        "Deprecation": 0,
        "Change": 0,
        "General": 0,
        "total_updates": 0
    }

    # Unique ID tracker for updates
    update_id_counter = 0

    for entry in root.findall('atom:entry', ns):
        title = entry.find('atom:title', ns).text
        updated_str = entry.find('atom:updated', ns).text
        
        # Parse and format the updated date
        # Example format: 2026-06-15T00:00:00-07:00
        formatted_date = ""
        try:
            # Try parsing offset like -07:00
            # Python datetime.fromisoformat supports offsets in newer versions
            dt = datetime.fromisoformat(updated_str)
            formatted_date = dt.strftime("%B %d, %Y")
        except Exception:
            formatted_date = title # Fallback to entry title which is typically the date
            
        link_elem = entry.find("atom:link[@rel='alternate']", ns)
        link = link_elem.get('href') if link_elem is not None else ""
        content_elem = entry.find('atom:content', ns)
        content_html = content_elem.text if content_elem is not None else ""

        # Parse content by splitting by <h3> tags
        parts = re.split(r'(<h3>.*?</h3>)', content_html)
        
        updates = []
        
        # If there is content before the first <h3> tag, capture it
        first_part = parts[0].strip() if parts else ""
        if first_part and len(re.sub(r'<[^>]*>', '', first_part).strip()) > 0:
            update_id_counter += 1
            updates.append({
                "id": f"up-{update_id_counter}",
                "type": "General",
                "content": clean_html_content(first_part)
            })
            stats["General"] += 1
            stats["total_updates"] += 1
            
        # Parse the alternating <h3>Type</h3> and content
        i = 1
        while i < len(parts):
            type_tag = parts[i]
            type_match = re.search(r'<h3>(.*?)</h3>', type_tag)
            type_text = type_match.group(1).strip() if type_match else "General"
            
            content = parts[i+1] if i+1 < len(parts) else ""
            content_cleaned = clean_html_content(content)
            
            # Map types to normalized categories if needed
            normalized_type = type_text.capitalize()
            if normalized_type not in ["Feature", "Issue", "Deprecation", "Change"]:
                normalized_type = "General"
                
            update_id_counter += 1
            updates.append({
                "id": f"up-{update_id_counter}",
                "type": normalized_type,
                "content": content_cleaned
            })
            
            # Update stats
            if normalized_type in stats:
                stats[normalized_type] += 1
            else:
                stats["General"] += 1
            stats["total_updates"] += 1
            
            i += 2

        if updates:
            parsed_entries.append({
                "title": title,
                "date": formatted_date,
                "link": link,
                "updates": updates
            })

    return {
        "entries": parsed_entries,
        "stats": stats,
        "fetched_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    }

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force_refresh = request.args.get('force_refresh', 'false').lower() == 'true'
    current_time = time.time()
    
    if force_refresh or cache["data"] is None or (current_time - cache["last_fetched"]) > CACHE_DURATION_SECS:
        try:
            parsed_data = parse_feed()
            cache["data"] = parsed_data
            cache["last_fetched"] = current_time
        except Exception as e:
            # If fetch fails but we have cached data, return cached data with a warning
            if cache["data"] is not None:
                response = jsonify(cache["data"])
                response.headers["X-Cache-Fetch-Error"] = str(e)
                return response
            return jsonify({"error": f"Failed to fetch release notes: {str(e)}"}), 500
            
    return jsonify(cache["data"])

if __name__ == '__main__':
    # Use environment variables if available
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=True)
