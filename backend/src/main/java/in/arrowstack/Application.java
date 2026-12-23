package in.arrowstack;

import java.time.Instant;
import java.util.*;
import javax.crypto.*;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import com.nimbusds.jose.jwk.source.ImmutableSecret;

@SpringBootApplication
public class Application {
    public static void main(String[] args) { SpringApplication.run(Application.class,args); }

    // Each local demo gets a fresh signing key on restart.
    @Bean SecretKey signingKey() throws Exception {
        var generator = KeyGenerator.getInstance("HmacSHA256");
        generator.init(256);
        return generator.generateKey();
    }
    @Bean JwtEncoder encoder(SecretKey key) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(key));
    }
    @Bean JwtDecoder decoder(SecretKey key) {
        return NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
    }
    @Bean SecurityFilterChain rules(HttpSecurity http) throws Exception {
        return http.csrf(c -> c.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                .requestMatchers("/api/register","/api/login").permitAll()
                .requestMatchers("/api/admin/**").hasAuthority("SCOPE_ADMIN")
                .requestMatchers("/api/**").authenticated()
                .anyRequest().permitAll())
            .oauth2ResourceServer(s -> s.jwt(j -> {})).build();
    }
}

@RestController
@RequestMapping("/api")
class Api {
    private final JdbcTemplate db;
    private final JwtEncoder encoder;
    private final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder(12);
    Api(JdbcTemplate db, JwtEncoder encoder) { this.db=db; this.encoder=encoder; }

    record Credentials(String email,String password) {}
    private String validate(Credentials c) {
        String email = Objects.toString(c.email(),"").strip().toLowerCase(Locale.ROOT);
        if (email.length()>180 || !email.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")
            || c.password()==null || c.password().length()<10
            || c.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length>72)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return email;
    }
    @PostMapping("/register")
    Map<String,String> register(@RequestBody Credentials c) {
        String email=validate(c);
        try {
            db.update("INSERT INTO members(email,pass_hash) VALUES (?,?)",email,bcrypt.encode(c.password()));
        } catch(DuplicateKeyException ex) { throw new ResponseStatusException(HttpStatus.CONFLICT); }
        return Map.of("email",email);
    }
    @PostMapping("/login")
    Map<String,String> login(@RequestBody Credentials c) {
        String email=validate(c);
        var users=db.queryForList("SELECT pass_hash,access_level FROM members WHERE email=?",email);
        if(users.isEmpty() || !bcrypt.matches(c.password(),(String)users.get(0).get("pass_hash")))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        String role=(String)users.get(0).get("access_level");
        Instant now=Instant.now();
        var claims=JwtClaimsSet.builder().subject(email).issuedAt(now).expiresAt(now.plusSeconds(1800))
            .claim("scope",role).build();
        var header=JwsHeader.with(MacAlgorithm.HS256).build();
        return Map.of("token",encoder.encode(JwtEncoderParameters.from(header,claims)).getTokenValue());
    }
    @GetMapping("/me")
    Map<String,String> profile(@AuthenticationPrincipal Jwt jwt) {
        return Map.of("email",jwt.getSubject(),"role",jwt.getClaimAsString("scope"));
    }
    @GetMapping("/admin/members")
    List<Map<String,Object>> members() {
        return db.queryForList("SELECT email,access_level FROM members ORDER BY id");
    }
        record Item(String title,String status,Long amount,String customer,java.time.LocalDate date) {
        String buyer() { return customer==null?"":customer.strip(); }
    }
    record OrderView(long id,String title,String stage,long amount,String customer,java.time.LocalDate date) {}
    private void check(Item i) {
        if(i.buyer().length()>100 || i.title()==null || i.title().isBlank() || i.title().length()>100 ||
            i.status()==null || !Set.of("Pending", "Paid", "Cancelled").contains(i.status()) ||
            i.amount()==null || i.amount()<1 || i.amount()>1000000000L)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
    @GetMapping("/items")
    List<OrderView> items(@AuthenticationPrincipal Jwt jwt) {
        return db.query("SELECT id,title,stage,amount,customer,order_date FROM entries WHERE owner_email=? ORDER BY id DESC",
            (rs,n)->new OrderView(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getLong(4),
                rs.getString(5),rs.getObject(6,java.time.LocalDate.class)),jwt.getSubject());
    }
    @PostMapping("/items")
    void add(@AuthenticationPrincipal Jwt jwt,@RequestBody Item item) {
        check(item);
        db.update("INSERT INTO entries(owner_email,title,stage,amount,customer,order_date) VALUES (?,?,?,?,?,?)",
            jwt.getSubject(),item.title().strip(),item.status(),item.amount(),item.buyer(),item.date());
    }
    @PutMapping("/items/{id}")
    void edit(@AuthenticationPrincipal Jwt jwt,@PathVariable long id,@RequestBody Item item) {
        check(item);
        if(db.update("UPDATE entries SET title=?,stage=?,amount=?,customer=?,order_date=? WHERE id=? AND owner_email=?",
            item.title().strip(),item.status(),item.amount(),item.buyer(),item.date(),id,jwt.getSubject())==0)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
    @DeleteMapping("/items/{id}")
    void remove(@AuthenticationPrincipal Jwt jwt,@PathVariable long id) {
        if(db.update("DELETE FROM entries WHERE id=? AND owner_email=?",id,jwt.getSubject())==0)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

}
